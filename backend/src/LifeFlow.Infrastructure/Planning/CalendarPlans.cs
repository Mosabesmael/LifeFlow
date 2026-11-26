using System.Data;
using System.Text.Json;
using LifeFlow.Application;
using LifeFlow.Application.Planning;
using LifeFlow.Domain;
using LifeFlow.Domain.Planning;
using Microsoft.EntityFrameworkCore;

namespace LifeFlow.Infrastructure.Planning;

public sealed partial class CalendarService
{
    public async Task<DayPlanView> Day(DateOnly date, CancellationToken ct)
    {
        CheckDate(date);
        var row = await db.Set<DayPlan>().FindAsync([actor.Id, date], ct);
        return row is null ? new(date, "", []) : DayView(row);
    }

    public async Task<DayPlanView> SaveDay(DateOnly date, DayPlanWrite input, CancellationToken ct)
    {
        CheckDate(date);
        if (input.TopTasks is null || input.TopTasks.Count > 3 || input.TopTasks.Distinct().Count() != input.TopTasks.Count ||
            input.Intent?.Length > 1000) throw new RuleViolation("Choose up to three different tasks and enter up to 1000 characters.");
        var selected = input.TopTasks.ToArray();
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        if (await db.Tasks.CountAsync(t => t.UserId == actor.Id && t.DeletedAt == null && selected.Contains(t.Id), ct) != selected.Length)
            throw new MissingRecord("Task");
        var row = await db.Set<DayPlan>().FindAsync([actor.Id, date], ct);
        if (row is null)
        {
            row = new DayPlan { UserId = actor.Id, Date = date };
            db.Add(row);
        }
        row.Intent = input.Intent?.Trim() ?? "";
        row.FirstTaskId = selected.Length > 0 ? selected[0] : null;
        row.SecondTaskId = selected.Length > 1 ? selected[1] : null;
        row.ThirdTaskId = selected.Length > 2 ? selected[2] : null;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return DayView(row);
    }

    public async Task<WeekPlanView> Week(DateOnly date, CancellationToken ct)
    {
        var start = await WeekStart(date, ct);
        var row = await db.Set<WeekPlan>().FindAsync([actor.Id, start], ct);
        return row is null ? new(start, "", "") : new(start, row.Goals, row.Plan);
    }

    public async Task<WeekPlanView> SaveWeek(DateOnly date, WeekPlanWrite input, CancellationToken ct)
    {
        var start = await WeekStart(date, ct);
        if (input.Goals?.Length > 3000 || input.Plan?.Length > 3000)
            throw new RuleViolation("Weekly planning fields may contain up to 3000 characters.");
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var row = await db.Set<WeekPlan>().FindAsync([actor.Id, start], ct);
        if (row is null)
        {
            row = new WeekPlan { UserId = actor.Id, StartsOn = start };
            db.Add(row);
        }
        row.Goals = input.Goals?.Trim() ?? "";
        row.Plan = input.Plan?.Trim() ?? "";
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return new(start, row.Goals, row.Plan);
    }

    public async Task<IReadOnlyList<DailyTemplateView>> Templates(CancellationToken ct)
    {
        var rows = await db.Set<DailyTemplate>().AsNoTracking().Where(t => t.UserId == actor.Id)
            .OrderBy(t => t.Name).Take(100).ToListAsync(ct);
        return rows.Select(TemplateView).ToArray();
    }

    public async Task<DailyTemplateView> SaveTemplate(Guid? id, DailyTemplateWrite input, CancellationToken ct)
    {
        var name = input.Name?.Trim();
        if (string.IsNullOrEmpty(name) || name.Length > 100 || input.Blocks is not { Count: > 0 and <= 20 } ||
            input.Blocks.Any(b => b is null || string.IsNullOrWhiteSpace(b.Title) || b.Title.Length > 200 || b.End <= b.Start))
            throw new RuleViolation("Enter a template name and up to twenty valid time blocks.");

        var row = id is { } templateId ? await RequireTemplate(templateId, ct) : new DailyTemplate { UserId = actor.Id };
        row.Name = name;
        row.Blocks = JsonSerializer.Serialize(input.Blocks);
        if (!id.HasValue) db.Add(row);
        await db.SaveChangesAsync(ct);
        return TemplateView(row);
    }

    public async Task ApplyTemplate(Guid id, DateOnly date, CancellationToken ct)
    {
        CheckDate(date);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var template = await RequireTemplate(id, ct);
        if (await db.Set<AppliedTemplate>().FindAsync([actor.Id, id, date], ct) is not null) return;
        var blocks = JsonSerializer.Deserialize<TemplateBlock[]>(template.Blocks)!;
        var zone = await Zone(ct);
        var now = clock.GetUtcNow();
        foreach (var block in blocks)
        {
            var start = Recurrence.At(date, block.Start, zone);
            var end = Recurrence.At(date, block.End, zone);
            if (end <= start) throw new RuleViolation("This template includes a time block in a daylight saving gap.");
            var item = CalendarEvent.Create(actor.Id, new(block.Title, date, StartAt: start, EndAt: end, TimeBlock: true), now);
            db.Add(item);
        }
        db.Add(new AppliedTemplate { UserId = actor.Id, Date = date, TemplateId = id });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public async Task DeleteTemplate(Guid id, CancellationToken ct)
    {
        db.Remove(await RequireTemplate(id, ct));
        await db.SaveChangesAsync(ct);
    }

    private async Task<DateOnly> WeekStart(DateOnly date, CancellationToken ct)
    {
        CheckDate(date);
        var first = await db.Settings.Where(s => s.UserId == actor.Id).Select(s => s.FirstDayOfWeek).SingleAsync(ct);
        return date.AddDays(-((int)date.DayOfWeek - first + 7) % 7);
    }

    private Task<DailyTemplate> RequireTemplate(Guid id, CancellationToken ct) =>
        FindTemplate(id, ct);

    private async Task<DailyTemplate> FindTemplate(Guid id, CancellationToken ct) =>
        await db.Set<DailyTemplate>().SingleOrDefaultAsync(t => t.UserId == actor.Id && t.Id == id, ct)
            ?? throw new MissingRecord("Template");

    private static DayPlanView DayView(DayPlan row) => new(row.Date, row.Intent,
        new Guid?[] { row.FirstTaskId, row.SecondTaskId, row.ThirdTaskId }.OfType<Guid>().ToArray());

    private static DailyTemplateView TemplateView(DailyTemplate template) =>
        new(template.Id, template.Name, JsonSerializer.Deserialize<TemplateBlock[]>(template.Blocks)!);
}
