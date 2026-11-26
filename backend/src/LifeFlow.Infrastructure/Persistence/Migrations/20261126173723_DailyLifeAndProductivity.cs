using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LifeFlow.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DailyLifeAndProductivity : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ActualDuration",
                table: "Tasks",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "GoalId",
                table: "Tasks",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ProjectId",
                table: "Tasks",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CalendarEvents",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    SpaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    StartDate = table.Column<DateOnly>(type: "date", nullable: false),
                    EndDate = table.Column<DateOnly>(type: "date", nullable: false),
                    StartAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    EndAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    TimeBlock = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    DeletedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CalendarEvents", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CalendarEvents_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_CalendarEvents_Spaces_UserId_SpaceId",
                        columns: x => new { x.UserId, x.SpaceId },
                        principalTable: "Spaces",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "DailyTemplates",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Blocks = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DailyTemplates", x => x.Id);
                    table.UniqueConstraint("AK_DailyTemplates_UserId_Id", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_DailyTemplates_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "DayPlans",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Intent = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    FirstTaskId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SecondTaskId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ThirdTaskId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DayPlans", x => new { x.UserId, x.Date });
                    table.ForeignKey(
                        name: "FK_DayPlans_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "IslamicPrayerLogs",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Prayer = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_IslamicPrayerLogs", x => new { x.UserId, x.Date, x.Prayer });
                    table.ForeignKey(
                        name: "FK_IslamicPrayerLogs_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "IslamicQuranGoals",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Unit = table.Column<int>(type: "int", nullable: false),
                    DailyTarget = table.Column<int>(type: "int", nullable: false),
                    Archived = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_IslamicQuranGoals", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_IslamicQuranGoals_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "IslamicSettings",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Method = table.Column<int>(type: "int", nullable: false),
                    AsrSchool = table.Column<int>(type: "int", nullable: false),
                    HijriAdjustment = table.Column<int>(type: "int", nullable: false),
                    ReminderMask = table.Column<int>(type: "int", nullable: false),
                    Location_City = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Location_Latitude = table.Column<double>(type: "float", nullable: false),
                    Location_Longitude = table.Column<double>(type: "float", nullable: false),
                    Location_TimeZone = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    Offsets_Asr = table.Column<int>(type: "int", nullable: false),
                    Offsets_Dhuhr = table.Column<int>(type: "int", nullable: false),
                    Offsets_Fajr = table.Column<int>(type: "int", nullable: false),
                    Offsets_Isha = table.Column<int>(type: "int", nullable: false),
                    Offsets_Maghrib = table.Column<int>(type: "int", nullable: false),
                    Offsets_Sunrise = table.Column<int>(type: "int", nullable: false),
                    Ramadan_Enabled = table.Column<bool>(type: "bit", nullable: false),
                    Ramadan_EndsOn = table.Column<DateOnly>(type: "date", nullable: true),
                    Ramadan_IftarReminder = table.Column<bool>(type: "bit", nullable: false),
                    Ramadan_StartsOn = table.Column<DateOnly>(type: "date", nullable: true),
                    Ramadan_SuhoorMinutesBeforeFajr = table.Column<int>(type: "int", nullable: false),
                    Ramadan_SuhoorReminder = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_IslamicSettings", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_IslamicSettings_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ProductivityFocusSessions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TaskId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SpaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    DurationSeconds = table.Column<int>(type: "int", nullable: true),
                    StartedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    ResumedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    EndedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    AccumulatedMilliseconds = table.Column<long>(type: "bigint", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityFocusSessions", x => x.Id);
                    table.UniqueConstraint("AK_ProductivityFocusSessions_UserId_Id", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_ProductivityFocusSessions_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_ProductivityFocusSessions_Spaces_UserId_SpaceId",
                        columns: x => new { x.UserId, x.SpaceId },
                        principalTable: "Spaces",
                        principalColumns: new[] { "UserId", "Id" });
                    table.ForeignKey(
                        name: "FK_ProductivityFocusSessions_Tasks_UserId_TaskId",
                        columns: x => new { x.UserId, x.TaskId },
                        principalTable: "Tasks",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "ProductivityGoals",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    Category = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    Reflection = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    SpaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    TargetDate = table.Column<DateOnly>(type: "date", nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    ProgressMode = table.Column<int>(type: "int", nullable: false),
                    ManualProgress = table.Column<int>(type: "int", nullable: false),
                    CompletedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ArchivedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityGoals", x => x.Id);
                    table.UniqueConstraint("AK_ProductivityGoals_UserId_Id", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_ProductivityGoals_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_ProductivityGoals_Spaces_UserId_SpaceId",
                        columns: x => new { x.UserId, x.SpaceId },
                        principalTable: "Spaces",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "ProductivityHabits",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    SpaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    IsReligious = table.Column<bool>(type: "bit", nullable: false),
                    IsPaused = table.Column<bool>(type: "bit", nullable: false),
                    CreatedOn = table.Column<DateOnly>(type: "date", nullable: false),
                    ArchivedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityHabits", x => x.Id);
                    table.UniqueConstraint("AK_ProductivityHabits_UserId_Id", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_ProductivityHabits_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_ProductivityHabits_Spaces_UserId_SpaceId",
                        columns: x => new { x.UserId, x.SpaceId },
                        principalTable: "Spaces",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "ProductivityMotivationFavorites",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MessageId = table.Column<string>(type: "varchar(32)", unicode: false, maxLength: 32, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityMotivationFavorites", x => new { x.UserId, x.MessageId });
                    table.ForeignKey(
                        name: "FK_ProductivityMotivationFavorites_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "ProductivityReviews",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Period = table.Column<int>(type: "int", nullable: false),
                    AnchorDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Accomplishments = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    Learned = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    Improvements = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    Priorities = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityReviews", x => new { x.UserId, x.Period, x.AnchorDate });
                    table.ForeignKey(
                        name: "FK_ProductivityReviews_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "PushDevices",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SessionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Channel = table.Column<int>(type: "int", nullable: false),
                    Endpoint = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: false),
                    EndpointHash = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                    PublicKey = table.Column<string>(type: "varchar(128)", unicode: false, maxLength: 128, nullable: true),
                    Auth = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: true),
                    DisabledAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PushDevices", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PushDevices_Sessions_SessionId",
                        column: x => x.SessionId,
                        principalTable: "Sessions",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "Reminders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    SourceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SpaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DueAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    AvailableAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    State = table.Column<int>(type: "int", nullable: false),
                    Automatic = table.Column<bool>(type: "bit", nullable: false),
                    Essential = table.Column<bool>(type: "bit", nullable: false),
                    OffsetMinutes = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Reminders", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Reminders_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "ReminderSettings",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DateOnlyTime = table.Column<TimeOnly>(type: "time", nullable: false),
                    Briefing = table.Column<bool>(type: "bit", nullable: false),
                    Motivation = table.Column<bool>(type: "bit", nullable: false),
                    WeeklyPlanning = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReminderSettings", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_ReminderSettings_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "RepeatSeries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    StartsOn = table.Column<DateOnly>(type: "date", nullable: false),
                    EndsOn = table.Column<DateOnly>(type: "date", nullable: true),
                    Frequency = table.Column<int>(type: "int", nullable: false),
                    Interval = table.Column<int>(type: "int", nullable: false),
                    TimeZone = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Template = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    NextIndex = table.Column<int>(type: "int", nullable: false),
                    NextDate = table.Column<DateOnly>(type: "date", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RepeatSeries", x => x.Id);
                    table.UniqueConstraint("AK_RepeatSeries_UserId_Id", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_RepeatSeries_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "TaskCompletionHistory",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TaskId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    At = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaskCompletionHistory", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TaskCompletionHistory_Tasks_UserId_TaskId",
                        columns: x => new { x.UserId, x.TaskId },
                        principalTable: "Tasks",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "TaskContent",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TaskId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Checklist = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Tags = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaskContent", x => new { x.UserId, x.TaskId });
                    table.ForeignKey(
                        name: "FK_TaskContent_Tasks_UserId_TaskId",
                        columns: x => new { x.UserId, x.TaskId },
                        principalTable: "Tasks",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "TaskDependencies",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TaskId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PrerequisiteId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaskDependencies", x => new { x.UserId, x.TaskId, x.PrerequisiteId });
                    table.ForeignKey(
                        name: "FK_TaskDependencies_Tasks_UserId_PrerequisiteId",
                        columns: x => new { x.UserId, x.PrerequisiteId },
                        principalTable: "Tasks",
                        principalColumns: new[] { "UserId", "Id" });
                    table.ForeignKey(
                        name: "FK_TaskDependencies_Tasks_UserId_TaskId",
                        columns: x => new { x.UserId, x.TaskId },
                        principalTable: "Tasks",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "VacationSettings",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StartsOn = table.Column<DateOnly>(type: "date", nullable: false),
                    EndsOn = table.Column<DateOnly>(type: "date", nullable: false),
                    Categories = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    SpaceIds = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    KeepEssential = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VacationSettings", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_VacationSettings_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "WeekPlans",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StartsOn = table.Column<DateOnly>(type: "date", nullable: false),
                    Goals = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: false),
                    Plan = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WeekPlans", x => new { x.UserId, x.StartsOn });
                    table.ForeignKey(
                        name: "FK_WeekPlans_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "AppliedTemplates",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TemplateId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppliedTemplates", x => new { x.UserId, x.TemplateId, x.Date });
                    table.ForeignKey(
                        name: "FK_AppliedTemplates_DailyTemplates_UserId_TemplateId",
                        columns: x => new { x.UserId, x.TemplateId },
                        principalTable: "DailyTemplates",
                        principalColumns: new[] { "UserId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "IslamicQuranLogs",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    GoalId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Amount = table.Column<int>(type: "int", nullable: false),
                    Passage = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_IslamicQuranLogs", x => new { x.UserId, x.GoalId, x.Date });
                    table.ForeignKey(
                        name: "FK_IslamicQuranLogs_IslamicQuranGoals_UserId_GoalId",
                        columns: x => new { x.UserId, x.GoalId },
                        principalTable: "IslamicQuranGoals",
                        principalColumns: new[] { "UserId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ProductivityGoalCovers",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    GoalId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ContentType = table.Column<string>(type: "varchar(24)", unicode: false, maxLength: 24, nullable: false),
                    Content = table.Column<byte[]>(type: "varbinary(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityGoalCovers", x => new { x.UserId, x.GoalId });
                    table.ForeignKey(
                        name: "FK_ProductivityGoalCovers_ProductivityGoals_UserId_GoalId",
                        columns: x => new { x.UserId, x.GoalId },
                        principalTable: "ProductivityGoals",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "ProductivityMilestones",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    GoalId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    TargetDate = table.Column<DateOnly>(type: "date", nullable: true),
                    Completed = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityMilestones", x => x.Id);
                    table.UniqueConstraint("AK_ProductivityMilestones_UserId_Id", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_ProductivityMilestones_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_ProductivityMilestones_ProductivityGoals_UserId_GoalId",
                        columns: x => new { x.UserId, x.GoalId },
                        principalTable: "ProductivityGoals",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "ProductivityProjects",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    GoalId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Title = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    SpaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    StartDate = table.Column<DateOnly>(type: "date", nullable: true),
                    TargetDate = table.Column<DateOnly>(type: "date", nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false),
                    ArchivedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityProjects", x => x.Id);
                    table.UniqueConstraint("AK_ProductivityProjects_UserId_Id", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_ProductivityProjects_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_ProductivityProjects_ProductivityGoals_UserId_GoalId",
                        columns: x => new { x.UserId, x.GoalId },
                        principalTable: "ProductivityGoals",
                        principalColumns: new[] { "UserId", "Id" });
                    table.ForeignKey(
                        name: "FK_ProductivityProjects_Spaces_UserId_SpaceId",
                        columns: x => new { x.UserId, x.SpaceId },
                        principalTable: "Spaces",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "ProductivityHabitLogs",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    HabitId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Value = table.Column<int>(type: "int", nullable: true),
                    IsRest = table.Column<bool>(type: "bit", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityHabitLogs", x => new { x.UserId, x.HabitId, x.Date });
                    table.ForeignKey(
                        name: "FK_ProductivityHabitLogs_ProductivityHabits_UserId_HabitId",
                        columns: x => new { x.UserId, x.HabitId },
                        principalTable: "ProductivityHabits",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "ProductivityHabitSchedules",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    HabitId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StartOn = table.Column<DateOnly>(type: "date", nullable: false),
                    Frequency = table.Column<int>(type: "int", nullable: false),
                    WeekdayMask = table.Column<int>(type: "int", nullable: false),
                    Measure = table.Column<int>(type: "int", nullable: false),
                    Target = table.Column<int>(type: "int", nullable: false),
                    ReminderTime = table.Column<TimeOnly>(type: "time", nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductivityHabitSchedules", x => new { x.UserId, x.HabitId, x.StartOn });
                    table.ForeignKey(
                        name: "FK_ProductivityHabitSchedules_ProductivityHabits_UserId_HabitId",
                        columns: x => new { x.UserId, x.HabitId },
                        principalTable: "ProductivityHabits",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "Notifications",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    ReadAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Notifications", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Notifications_Reminders_Id",
                        column: x => x.Id,
                        principalTable: "Reminders",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "RepeatOccurrences",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    ItemId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SeriesId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RepeatOccurrences", x => new { x.UserId, x.Kind, x.ItemId });
                    table.ForeignKey(
                        name: "FK_RepeatOccurrences_RepeatSeries_UserId_SeriesId",
                        columns: x => new { x.UserId, x.SeriesId },
                        principalTable: "RepeatSeries",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "LibraryEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(max)", maxLength: 32000, nullable: true),
                    Format = table.Column<int>(type: "int", nullable: false),
                    Url = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                    Tags = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: true),
                    SpaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    TaskId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ProjectId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ResourceType = table.Column<int>(type: "int", nullable: true),
                    Progress = table.Column<int>(type: "int", nullable: false),
                    IsPinned = table.Column<bool>(type: "bit", nullable: false),
                    IsFavorite = table.Column<bool>(type: "bit", nullable: false),
                    FileName = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: true),
                    ContentType = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: true),
                    FileSize = table.Column<long>(type: "bigint", nullable: true),
                    UploadExpiresAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ArchivedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    DeletedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LibraryEntries", x => x.Id);
                    table.UniqueConstraint("AK_LibraryEntries_UserId_Id", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_LibraryEntries_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_LibraryEntries_ProductivityProjects_UserId_ProjectId",
                        columns: x => new { x.UserId, x.ProjectId },
                        principalTable: "ProductivityProjects",
                        principalColumns: new[] { "UserId", "Id" });
                    table.ForeignKey(
                        name: "FK_LibraryEntries_Spaces_UserId_SpaceId",
                        columns: x => new { x.UserId, x.SpaceId },
                        principalTable: "Spaces",
                        principalColumns: new[] { "UserId", "Id" });
                    table.ForeignKey(
                        name: "FK_LibraryEntries_Tasks_UserId_TaskId",
                        columns: x => new { x.UserId, x.TaskId },
                        principalTable: "Tasks",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "PushDispatches",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NotificationId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DeviceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    State = table.Column<int>(type: "int", nullable: false),
                    Attempts = table.Column<int>(type: "int", nullable: false),
                    NextAttemptAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    ProviderReceipt = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: true),
                    ReceiptCheckedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PushDispatches", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PushDispatches_Notifications_NotificationId",
                        column: x => x.NotificationId,
                        principalTable: "Notifications",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_PushDispatches_PushDevices_DeviceId",
                        column: x => x.DeviceId,
                        principalTable: "PushDevices",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "LibraryConversions",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Target = table.Column<int>(type: "int", nullable: false),
                    CreatedId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LibraryConversions", x => new { x.UserId, x.Id });
                    table.ForeignKey(
                        name: "FK_LibraryConversions_LibraryEntries_UserId_SourceId",
                        columns: x => new { x.UserId, x.SourceId },
                        principalTable: "LibraryEntries",
                        principalColumns: new[] { "UserId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "PushAttempts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DispatchId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    At = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Result = table.Column<int>(type: "int", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PushAttempts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PushAttempts_PushDispatches_DispatchId",
                        column: x => x.DispatchId,
                        principalTable: "PushDispatches",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateIndex(
                name: "IX_Tasks_UserId_GoalId",
                table: "Tasks",
                columns: new[] { "UserId", "GoalId" });

            migrationBuilder.CreateIndex(
                name: "IX_Tasks_UserId_ProjectId",
                table: "Tasks",
                columns: new[] { "UserId", "ProjectId" });

            migrationBuilder.CreateIndex(
                name: "IX_CalendarEvents_UserId_DeletedAt_StartDate_EndDate",
                table: "CalendarEvents",
                columns: new[] { "UserId", "DeletedAt", "StartDate", "EndDate" });

            migrationBuilder.CreateIndex(
                name: "IX_CalendarEvents_UserId_SpaceId",
                table: "CalendarEvents",
                columns: new[] { "UserId", "SpaceId" });

            migrationBuilder.CreateIndex(
                name: "IX_IslamicQuranGoals_UserId_Archived",
                table: "IslamicQuranGoals",
                columns: new[] { "UserId", "Archived" });

            migrationBuilder.CreateIndex(
                name: "IX_IslamicQuranLogs_UserId_Date",
                table: "IslamicQuranLogs",
                columns: new[] { "UserId", "Date" });

            migrationBuilder.CreateIndex(
                name: "IX_LibraryConversions_UserId_SourceId",
                table: "LibraryConversions",
                columns: new[] { "UserId", "SourceId" });

            migrationBuilder.CreateIndex(
                name: "IX_LibraryEntries_UploadExpiresAt",
                table: "LibraryEntries",
                column: "UploadExpiresAt");

            migrationBuilder.CreateIndex(
                name: "IX_LibraryEntries_UserId_FileSize",
                table: "LibraryEntries",
                columns: new[] { "UserId", "FileSize" });

            migrationBuilder.CreateIndex(
                name: "IX_LibraryEntries_UserId_Kind_DeletedAt_ArchivedAt_UpdatedAt",
                table: "LibraryEntries",
                columns: new[] { "UserId", "Kind", "DeletedAt", "ArchivedAt", "UpdatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_LibraryEntries_UserId_ProjectId",
                table: "LibraryEntries",
                columns: new[] { "UserId", "ProjectId" });

            migrationBuilder.CreateIndex(
                name: "IX_LibraryEntries_UserId_SpaceId",
                table: "LibraryEntries",
                columns: new[] { "UserId", "SpaceId" });

            migrationBuilder.CreateIndex(
                name: "IX_LibraryEntries_UserId_TaskId",
                table: "LibraryEntries",
                columns: new[] { "UserId", "TaskId" });

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_UserId_CreatedAt",
                table: "Notifications",
                columns: new[] { "UserId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityFocusSessions_UserId",
                table: "ProductivityFocusSessions",
                column: "UserId",
                unique: true,
                filter: "[EndedAt] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityFocusSessions_UserId_EndedAt",
                table: "ProductivityFocusSessions",
                columns: new[] { "UserId", "EndedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityFocusSessions_UserId_SpaceId",
                table: "ProductivityFocusSessions",
                columns: new[] { "UserId", "SpaceId" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityFocusSessions_UserId_TaskId",
                table: "ProductivityFocusSessions",
                columns: new[] { "UserId", "TaskId" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityGoals_UserId_ArchivedAt_Id",
                table: "ProductivityGoals",
                columns: new[] { "UserId", "ArchivedAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityGoals_UserId_SpaceId",
                table: "ProductivityGoals",
                columns: new[] { "UserId", "SpaceId" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityHabitLogs_UserId_Date",
                table: "ProductivityHabitLogs",
                columns: new[] { "UserId", "Date" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityHabits_UserId_ArchivedAt_Id",
                table: "ProductivityHabits",
                columns: new[] { "UserId", "ArchivedAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityHabits_UserId_SpaceId",
                table: "ProductivityHabits",
                columns: new[] { "UserId", "SpaceId" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityMilestones_UserId_GoalId",
                table: "ProductivityMilestones",
                columns: new[] { "UserId", "GoalId" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityProjects_UserId_ArchivedAt_Id",
                table: "ProductivityProjects",
                columns: new[] { "UserId", "ArchivedAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityProjects_UserId_GoalId",
                table: "ProductivityProjects",
                columns: new[] { "UserId", "GoalId" });

            migrationBuilder.CreateIndex(
                name: "IX_ProductivityProjects_UserId_SpaceId",
                table: "ProductivityProjects",
                columns: new[] { "UserId", "SpaceId" });

            migrationBuilder.CreateIndex(
                name: "IX_PushAttempts_DispatchId",
                table: "PushAttempts",
                column: "DispatchId");

            migrationBuilder.CreateIndex(
                name: "IX_PushDevices_Channel_EndpointHash",
                table: "PushDevices",
                columns: new[] { "Channel", "EndpointHash" },
                unique: true,
                filter: "[DisabledAt] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PushDevices_SessionId",
                table: "PushDevices",
                column: "SessionId");

            migrationBuilder.CreateIndex(
                name: "IX_PushDevices_UserId_SessionId_Channel",
                table: "PushDevices",
                columns: new[] { "UserId", "SessionId", "Channel" });

            migrationBuilder.CreateIndex(
                name: "IX_PushDispatches_DeviceId",
                table: "PushDispatches",
                column: "DeviceId");

            migrationBuilder.CreateIndex(
                name: "IX_PushDispatches_NotificationId_DeviceId",
                table: "PushDispatches",
                columns: new[] { "NotificationId", "DeviceId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PushDispatches_State_NextAttemptAt",
                table: "PushDispatches",
                columns: new[] { "State", "NextAttemptAt" });

            migrationBuilder.CreateIndex(
                name: "IX_Reminders_State_AvailableAt",
                table: "Reminders",
                columns: new[] { "State", "AvailableAt" });

            migrationBuilder.CreateIndex(
                name: "IX_Reminders_UserId_Kind_SourceId_DueAt",
                table: "Reminders",
                columns: new[] { "UserId", "Kind", "SourceId", "DueAt" },
                unique: true,
                filter: "[State] <> 2 AND [SourceId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Reminders_UserId_Kind_SourceId_State",
                table: "Reminders",
                columns: new[] { "UserId", "Kind", "SourceId", "State" });

            migrationBuilder.CreateIndex(
                name: "IX_RepeatOccurrences_SeriesId_Date",
                table: "RepeatOccurrences",
                columns: new[] { "SeriesId", "Date" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RepeatOccurrences_UserId_SeriesId",
                table: "RepeatOccurrences",
                columns: new[] { "UserId", "SeriesId" });

            migrationBuilder.CreateIndex(
                name: "IX_RepeatSeries_NextDate",
                table: "RepeatSeries",
                column: "NextDate");

            migrationBuilder.CreateIndex(
                name: "IX_TaskCompletionHistory_UserId_TaskId_At",
                table: "TaskCompletionHistory",
                columns: new[] { "UserId", "TaskId", "At" });

            migrationBuilder.CreateIndex(
                name: "IX_TaskDependencies_UserId_PrerequisiteId",
                table: "TaskDependencies",
                columns: new[] { "UserId", "PrerequisiteId" });

            migrationBuilder.AddForeignKey(
                name: "FK_Tasks_ProductivityGoals_UserId_GoalId",
                table: "Tasks",
                columns: new[] { "UserId", "GoalId" },
                principalTable: "ProductivityGoals",
                principalColumns: new[] { "UserId", "Id" });

            migrationBuilder.AddForeignKey(
                name: "FK_Tasks_ProductivityProjects_UserId_ProjectId",
                table: "Tasks",
                columns: new[] { "UserId", "ProjectId" },
                principalTable: "ProductivityProjects",
                principalColumns: new[] { "UserId", "Id" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Tasks_ProductivityGoals_UserId_GoalId",
                table: "Tasks");

            migrationBuilder.DropForeignKey(
                name: "FK_Tasks_ProductivityProjects_UserId_ProjectId",
                table: "Tasks");

            migrationBuilder.DropTable(
                name: "AppliedTemplates");

            migrationBuilder.DropTable(
                name: "CalendarEvents");

            migrationBuilder.DropTable(
                name: "DayPlans");

            migrationBuilder.DropTable(
                name: "IslamicPrayerLogs");

            migrationBuilder.DropTable(
                name: "IslamicQuranLogs");

            migrationBuilder.DropTable(
                name: "IslamicSettings");

            migrationBuilder.DropTable(
                name: "LibraryConversions");

            migrationBuilder.DropTable(
                name: "ProductivityFocusSessions");

            migrationBuilder.DropTable(
                name: "ProductivityGoalCovers");

            migrationBuilder.DropTable(
                name: "ProductivityHabitLogs");

            migrationBuilder.DropTable(
                name: "ProductivityHabitSchedules");

            migrationBuilder.DropTable(
                name: "ProductivityMilestones");

            migrationBuilder.DropTable(
                name: "ProductivityMotivationFavorites");

            migrationBuilder.DropTable(
                name: "ProductivityReviews");

            migrationBuilder.DropTable(
                name: "PushAttempts");

            migrationBuilder.DropTable(
                name: "ReminderSettings");

            migrationBuilder.DropTable(
                name: "RepeatOccurrences");

            migrationBuilder.DropTable(
                name: "TaskCompletionHistory");

            migrationBuilder.DropTable(
                name: "TaskContent");

            migrationBuilder.DropTable(
                name: "TaskDependencies");

            migrationBuilder.DropTable(
                name: "VacationSettings");

            migrationBuilder.DropTable(
                name: "WeekPlans");

            migrationBuilder.DropTable(
                name: "DailyTemplates");

            migrationBuilder.DropTable(
                name: "IslamicQuranGoals");

            migrationBuilder.DropTable(
                name: "LibraryEntries");

            migrationBuilder.DropTable(
                name: "ProductivityHabits");

            migrationBuilder.DropTable(
                name: "PushDispatches");

            migrationBuilder.DropTable(
                name: "RepeatSeries");

            migrationBuilder.DropTable(
                name: "ProductivityProjects");

            migrationBuilder.DropTable(
                name: "Notifications");

            migrationBuilder.DropTable(
                name: "PushDevices");

            migrationBuilder.DropTable(
                name: "ProductivityGoals");

            migrationBuilder.DropTable(
                name: "Reminders");

            migrationBuilder.DropIndex(
                name: "IX_Tasks_UserId_GoalId",
                table: "Tasks");

            migrationBuilder.DropIndex(
                name: "IX_Tasks_UserId_ProjectId",
                table: "Tasks");

            migrationBuilder.DropColumn(
                name: "ActualDuration",
                table: "Tasks");

            migrationBuilder.DropColumn(
                name: "GoalId",
                table: "Tasks");

            migrationBuilder.DropColumn(
                name: "ProjectId",
                table: "Tasks");
        }
    }
}
