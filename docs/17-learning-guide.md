# Learning Guide

In the core flow, a client submits a request to an API route. The route gets the acting user from the authenticated principal. The use case validates the task and its relationships, creates or updates a domain entity and persists it through the application boundary. EF Core translates owner-scoped queries and version checks to SQL.

## Accounts and sessions

`AccountEndpoints` binds HTTP inputs. `Accounts` hands password validation and identity tokens to ASP.NET Core Identity. Registration wraps the Identity user, settings and Islamic Life space in one transaction. `SessionTokens` signs the access token and `Accounts.Refresh` rotates the refresh hash with a conditional SQL update. A second request with the old hash cannot consume it again. `DependencyInjection` verifies that the JWT still points to an active session.

Try tracing one login from `AccountEndpoints.MapAccountEndpoints` to `Accounts.Login`, then follow the short authorization check on the next request. Identity houses email and credentials. A separate session row allows a user to sign out a single device.

## Spaces

`WorkspaceService.SaveSpace` checks the proposed parent and uses `WorkspaceHierarchy.CheckSpaceParent` to test both ancestors and descendant depth. `LifeSpace` validates its name, icon and color and protects Islamic Life. SQL composite foreign keys enforce same-owner parent relationships. Serializable transactions protect topology checks when writes overlap.

## Tasks and Inbox

`TaskItem.Create(userId, new TaskDetails("Review EF Core"), now)` creates a task with no date or space. `WorkspaceStore.ListTasks` implements Inbox by adding `SpaceId == null` to the account query. Follow `WorkspaceService.SaveTask` for relation validation and `TaskItem.Update` for completion timestamps. The task query projects into `TaskView` before transferring rows to the API.

**Interview question** Why use optimistic versions? Two devices may edit the same task after reading the same state. The first write advances the version. The second receives a conflict and can reload rather than overwriting the first edit.

**Interview question** How do you stop an ID from exposing another user's task? Scope every query to the authenticated account and model ownership in database relationships. UUIDs help synchronization but do not replace authorization.

**Interview question** Why store a date without a time? A task due on a local calendar date should stay on that date when converted across time zones. Use DateOnly for that concept and UTC instants for exact scheduled times.

## Recurrence and reminders

Read `RepeatService.Save`, then `RepeatService.Generate`. The anchor, recurrence index and time zone make monthly repeats and daylight saving behavior deterministic. Each generated item is a real task or event. An occurrence row ties that item to the series and SQL enforces one item per occurrence date.

`ReminderPlanner.TaskChanged` recalculates pending reminders as part of the same transaction that changes the task. `NotificationWorker.ProcessDue` checks quiet hours, vacation and notification preferences. It creates one in-app row and device outbox rows. `NotificationWorker.Dispatch` claims a dispatch in SQL before a network call and appends attempt history. A provider acknowledgment can be recorded even when the operating system has yet to display a notification.

**Interview question** How do jobs remain idempotent? Give the effect a stable identity, persist its state with the application data, guard the dispatch claim atomically, and enforce uniqueness in SQL. Record uncertain delivery attempts instead of assuming whether a remote service received them.

## Private content and productivity

Follow `LibraryService` for owner-scoped lookups and the short-lived ticket flow. Library entity metadata and task/project links are validated before private file access. Read `ProductivityService` and the habit and focus domain types to see date-keyed logs, persisted timer state, optimistic updates and computed goal progress.
