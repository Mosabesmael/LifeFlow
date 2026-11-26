using LifeFlow.Domain;

namespace LifeFlow.Domain.Tests;

public sealed class ProductivityRulesTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-11-26T10:00:00Z");
    private static readonly DateOnly Thursday = new(2026, 11, 26);

    [Fact]
    public void Timer_excludes_paused_time_and_caps_a_finished_interval_at_its_deadline()
    {
        var session = ProductivityFocusSession.Start(Guid.NewGuid(), null, null, FocusKind.Focus, 1500, Now);
        session.Apply(FocusAction.Pause, Now.AddMinutes(10));
        Assert.Equal(600_000, session.ElapsedMilliseconds(Now.AddHours(3)));
        session.Apply(FocusAction.Resume, Now.AddHours(3));
        Assert.True(session.CompleteIfExpired(Now.AddHours(8)));
        Assert.Equal(Now.AddHours(3).AddMinutes(15), session.EndedAt);
        Assert.Equal(1_500_000, session.ElapsedMilliseconds(Now.AddHours(9)));
        Assert.Equal(FocusStatus.Completed, session.Status);
    }

    [Fact]
    public void Stopwatch_keeps_elapsed_time_when_stopped()
    {
        var session = ProductivityFocusSession.Start(Guid.NewGuid(), null, null, FocusKind.Stopwatch, null, Now);
        session.Apply(FocusAction.Stop, Now.AddMilliseconds(87_300));
        Assert.Equal(87_300, session.ElapsedMilliseconds(Now.AddHours(1)));
        Assert.Equal(FocusStatus.Interrupted, session.Status);
    }

    [Fact]
    public void Custom_habit_is_scheduled_only_on_selected_weekdays_after_start()
    {
        var schedule = new ProductivityHabitSchedule(Guid.NewGuid(), Guid.NewGuid(), Thursday, HabitFrequency.Custom,
            [DayOfWeek.Thursday, DayOfWeek.Saturday], HabitMeasure.Count, 10, null, true);
        Assert.False(schedule.OccursOn(Thursday.AddDays(-7)));
        Assert.True(schedule.OccursOn(Thursday));
        Assert.False(schedule.OccursOn(Thursday.AddDays(1)));
        Assert.True(schedule.OccursOn(Thursday.AddDays(2)));
    }

    [Fact]
    public void Rest_and_partial_habit_entries_are_distinct_from_completed_occurrences()
    {
        var log = new ProductivityHabitLog(Guid.NewGuid(), Guid.NewGuid(), Thursday, 5, false, Now);
        Assert.False(log.Reached(10));
        log.Correct(10, false, Now);
        Assert.True(log.Reached(10));
        log.Correct(null, true, Now);
        Assert.Null(log.Value);
        Assert.False(log.Reached(10));
    }
}
