using LifeFlow.Application;
using LifeFlow.Domain;
using Microsoft.EntityFrameworkCore;
using TaskStatus = LifeFlow.Domain.TaskStatus;

namespace LifeFlow.Infrastructure.Persistence;

public sealed partial class ProductivityService
{
    private IQueryable<ProductivityReview> OwnedReviews => db.Set<ProductivityReview>().Where(r => r.UserId == Owner);
    private IQueryable<ProductivityMotivationFavorite> OwnedFavorites =>
        db.Set<ProductivityMotivationFavorite>().Where(f => f.UserId == Owner);

    public async Task<ProductivityAnalytics> Analytics(DateOnly? from, DateOnly? to, CancellationToken ct)
    {
        var now = Now;
        var zone = await Zone(ct);
        var today = LocalDay.From(now, zone).Date;
        var (start, end) = Range(from, to, today, 7);
        var startUtc = UtcMidnight(start, zone);
        var endUtc = UtcMidnight(end.AddDays(1), zone);
        await ReconcileFocus(now, ct);
        var taskCompletions = await OpenWorkspaceTasks.Where(t => t.CompletedAt >= startUtc && t.CompletedAt < endUtc)
            .Select(t => t.CompletedAt!.Value).ToArrayAsync(ct);
        var calendarTasks = OpenWorkspaceTasks.Where(t => (t.ScheduledDate ?? t.DueDate) >= start &&
            (t.ScheduledDate ?? t.DueDate) <= end);
        var total = await calendarTasks.CountAsync(ct);
        var scheduledCompletions = await calendarTasks.CountAsync(t => t.CompletedAt < endUtc, ct);
        var pending = await calendarTasks.CountAsync(t => t.Status != TaskStatus.Completed, ct);
        var overdue = await calendarTasks.CountAsync(t => t.Status != TaskStatus.Completed && t.DueDate < today, ct);

        var focus = await FocusDurations(startUtc, endUtc, ct);
        var habitLogs = await (from log in OwnedLogs.AsNoTracking()
                               join habit in OwnedHabits.AsNoTracking() on log.HabitId equals habit.Id
                               where !habit.IsReligious && log.Date >= start && log.Date <= end && !log.IsRest
                               select log).ToArrayAsync(ct);
        var habitIds = habitLogs.Select(log => log.HabitId).Distinct().ToArray();
        var scheduleHistory = (await OwnedSchedules.AsNoTracking()
            .Where(s => habitIds.Contains(s.HabitId) && s.StartOn <= end)
            .OrderByDescending(s => s.StartOn).ToArrayAsync(ct)).ToLookup(s => s.HabitId);
        var habitCounts = habitLogs.Where(log => scheduleHistory[log.HabitId].FirstOrDefault(s => s.StartOn <= log.Date) is { } schedule &&
            log.Reached(schedule.Target)).ToLookup(log => log.Date);
        var completedByDay = taskCompletions.ToLookup(at => LocalDate(at, zone));
        var focusByDay = focus.ToLookup(item => LocalDate(item.EndedAt, zone));
        var activity = Enumerable.Range(start.DayNumber, end.DayNumber - start.DayNumber + 1).Select(number =>
        {
            var date = DateOnly.FromDayNumber(number);
            return new ActivityDay(date, completedByDay[date].Count(), focusByDay[date].Sum(s => s.Milliseconds), habitCounts[date].Count());
        }).ToArray();
        var spaceIds = focus.Where(s => s.SpaceId.HasValue).Select(s => s.SpaceId!.Value).Distinct().ToArray();
        var names = await db.Spaces.AsNoTracking().Where(s => s.UserId == Owner && spaceIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id, s => s.Name, ct);
        var timeBySpace = focus.GroupBy(s => s.SpaceId).Select(group => new SpaceTime(group.Key,
            group.Key is { } id ? names.GetValueOrDefault(id) : null, group.Sum(s => s.Milliseconds)))
            .OrderByDescending(s => s.FocusMilliseconds).ToArray();
        return new(start, end, taskCompletions.Length, pending, overdue, Percentage(scheduledCompletions, total), total,
            focus.Sum(s => s.Milliseconds), activity, timeBySpace, await Goals(false, ct));
    }

    public async Task<ReviewView> Review(ReviewPeriod period, DateOnly? date, CancellationToken ct)
    {
        var (start, end, zone) = await ReviewRange(period, date, ct);
        var review = await OwnedReviews.AsNoTracking().SingleOrDefaultAsync(r => r.Period == period && r.AnchorDate == start, ct);
        return await BuildReview(period, start, end, zone, review, ct);
    }

    public async Task<ReviewView> SaveReview(ReviewPeriod period, DateOnly date, ReviewWrite input, CancellationToken ct)
    {
        var (start, end, zone) = await ReviewRange(period, date, ct);
        var review = await SerialWrite(async () =>
        {
            var row = await OwnedReviews.SingleOrDefaultAsync(r => r.Period == period && r.AnchorDate == start, ct);
            if (row is null)
            {
                if (input.Version.HasValue) throw new VersionConflict();
                row = new(Owner, period, start);
                db.Add(row);
            }
            else
            {
                CheckVersion(input.Version, row.Version);
            }
            row.Update(input.Accomplishments, input.Learned, input.Improvements, input.Priorities, Now);
            return row;
        }, ct);
        return await BuildReview(period, start, end, zone, review, ct);
    }

    private async Task<(DateOnly Start, DateOnly End, TimeZoneInfo Zone)> ReviewRange(ReviewPeriod period, DateOnly? date, CancellationToken ct)
    {
        if (!Enum.IsDefined(period)) throw new RuleViolation("Choose a supported review period.");
        var preferences = await accounts.GetPreferences(Owner, ct);
        var zone = TimeZoneInfo.FindSystemTimeZoneById(preferences.TimeZone);
        var today = LocalDate(Now, zone);
        var day = date ?? today;
        if (day > today || day.Year < 1900) throw new RuleViolation("Choose a past or current review date.");
        if (period == ReviewPeriod.Daily) return (day, day, zone);
        var start = day.AddDays(-(((int)day.DayOfWeek - preferences.FirstDayOfWeek + 7) % 7));
        return (start, start.AddDays(6), zone);
    }

    private async Task<ReviewView> BuildReview(ReviewPeriod period, DateOnly start, DateOnly end, TimeZoneInfo zone,
        ProductivityReview? review, CancellationToken ct)
    {
        await ReconcileFocus(Now, ct);
        var startUtc = UtcMidnight(start, zone);
        var endUtc = UtcMidnight(end.AddDays(1), zone);
        var completedGoals = await OwnedGoals.CountAsync(g => g.CompletedAt >= startUtc && g.CompletedAt < endUtc, ct);
        var unfinished = await OpenWorkspaceTasks.CountAsync(t => t.Status != TaskStatus.Completed &&
            (t.ScheduledDate ?? t.DueDate) >= start && (t.ScheduledDate ?? t.DueDate) <= end, ct);
        var focus = await FocusDurations(startUtc, endUtc, ct);
        return new(period, start, end, review?.Accomplishments, review?.Learned, review?.Improvements, review?.Priorities,
            review?.Version, completedGoals, unfinished, focus.Sum(s => s.Milliseconds));
    }

    private sealed record FocusDuration(Guid? SpaceId, DateTimeOffset EndedAt, long Milliseconds);

    private Task<FocusDuration[]> FocusDurations(DateTimeOffset from, DateTimeOffset to, CancellationToken ct) =>
        OwnedFocus.AsNoTracking().Where(s => (s.Kind == FocusKind.Focus || s.Kind == FocusKind.Stopwatch) &&
            s.EndedAt >= from && s.EndedAt < to).Select(s =>
            new FocusDuration(s.SpaceId, s.EndedAt!.Value, s.AccumulatedMilliseconds)).ToArrayAsync(ct);

    private static DateOnly LocalDate(DateTimeOffset at, TimeZoneInfo zone) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(at, zone).DateTime);

    private static DateTimeOffset UtcMidnight(DateOnly date, TimeZoneInfo zone)
    {
        var local = date.ToDateTime(TimeOnly.MinValue);
        while (zone.IsInvalidTime(local)) local = local.AddMinutes(1);
        var offset = zone.IsAmbiguousTime(local) ? zone.GetAmbiguousTimeOffsets(local).Max() : zone.GetUtcOffset(local);
        return new DateTimeOffset(local, offset).ToUniversalTime();
    }

    public async Task<MotivationBoard> Motivation(CancellationToken ct)
    {
        var date = await Today(ct);
        var preferences = await accounts.GetPreferences(Owner, ct);
        var favorites = (await OwnedFavorites.AsNoTracking().Select(f => f.MessageId).ToArrayAsync(ct)).ToHashSet();
        var messages = MotivationCatalog.Where(m => preferences.ShowIslamicOnDashboard || m.Category != "islamic").ToArray();
        var currentMessage = messages[date.DayNumber % messages.Length];
        return new(currentMessage with { Favorite = favorites.Contains(currentMessage.Id) },
            MotivationCatalog.Where(m => favorites.Contains(m.Id)).Select(m => m with { Favorite = true }).ToArray());
    }

    public Task<MotivationMessage> Favorite(string id, bool favorite, CancellationToken ct) => SerialWrite(async () =>
    {
        var message = MotivationCatalog.FirstOrDefault(m => m.Id == id) ?? throw new MissingRecord("Motivation message");
        var saved = await OwnedFavorites.SingleOrDefaultAsync(f => f.MessageId == id, ct);
        if (favorite && saved is null) db.Add(new ProductivityMotivationFavorite(Owner, id));
        if (!favorite && saved is not null) db.Remove(saved);
        return message with { Favorite = favorite };
    }, ct);

    private static readonly MotivationMessage[] MotivationCatalog =
    [
        new("learning-one", "learning", "Write down one question worth exploring today.", "اكتب سؤالًا واحدًا يستحق أن تبحث عن إجابته اليوم."),
        new("rest-one", "rest", "Put a pause in your plans before your energy asks for one.", "اترك وقتًا للراحة في خطتك قبل أن تحتاج إليها."),
        new("growth-one", "growth", "Compare today's attempt with what you knew when you began.", "قارن محاولتك اليوم بما كنت تعرفه حين بدأت."),
        new("balance-one", "balance", "Leave time for a person or activity you care about.", "خصّص وقتًا لشخص عزيز عليك أو لنشاط تحبه."),
        new("discipline-one", "discipline", "Make the first step small enough to start now.", "اجعل الخطوة الأولى صغيرة بما يكفي لتبدأ الآن."),
        new("islamic-one", "islamic", "Take a quiet moment to check the intention behind a good deed.", "خذ لحظة هادئة لتتأمل نيتك قبل عملٍ طيب."),
        new("patience-one", "patience", "Give yourself time to practice a skill before judging the result.", "أعطِ نفسك وقتًا لتتدرّب على المهارة قبل أن تحكم على النتيجة."),
        new("general-one", "general", "Pick one thing you would be glad to finish today.", "اختر مهمة واحدة يسعدك إنجازها اليوم."),
        new("learning-two", "learning", "Explain something you learned in one sentence of your own.", "اشرح شيئًا تعلمته في جملة واحدة بأسلوبك."),
        new("rest-two", "rest", "Set an end time for work and make room for a slow evening.", "حدّد وقتًا لإنهاء العمل واترك مساحة لأمسية هادئة."),
        new("growth-two", "growth", "Write down the part of a hard task that felt easier this time.", "اكتب الجزء من المهمة الصعبة الذي بدا أسهل هذه المرة."),
        new("balance-two", "balance", "Leave some space in your schedule for a change of plans.", "اترك مساحة في جدولك لأي تغيير في الخطط."),
        new("discipline-two", "discipline", "Set out what you need for the task before you begin.", "جهّز ما تحتاج إليه للمهمة قبل أن تبدأ."),
        new("islamic-two", "islamic", "Think of something you are grateful to Allah for today.", "تذكّر نعمة تحمد الله عليها اليوم."),
        new("patience-two", "patience", "Give a difficult step another try when you have rested.", "جرّب الخطوة الصعبة مرة أخرى بعد أن ترتاح."),
        new("general-two", "general", "Make time to notice what went well this week.", "خصص وقتًا لملاحظة ما سار بشكل جيد هذا الأسبوع.")
    ];
}
