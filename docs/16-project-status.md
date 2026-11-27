# Project Status

## Phase 1 · Foundation and working core

Implemented and verified locally on 2026-11-26. Verification uses Windows, .NET SDK 10.0.402, Node.js 24, SQL Server LocalDB and Microsoft Edge. The workspace began empty.

### Delivered

- Four backend projects and separate domain, application and SQL Server integration test projects under `backend/`.
- Account registration, verification and password flows, device sessions, profile and personal settings.
- Personal Life Spaces, nested space validation, task management, Quick Add, Inbox and standard task views.
- Responsive React screens and matching Expo foundations. Shared TypeScript contracts, API client, localization and design tokens live under `frontend/packages/`.
- The product documents, architecture decisions, deployment and learning guides.

### Database and API

`20261126124831_InitialCore` creates the Identity schema, user settings, sessions, spaces and tasks. It adds owner-scoped indexes, composite relationship constraints and task and space concurrency versions. The SQL Server migration ran against fresh integration and browser test databases. EF Core reported no pending model changes and generated an idempotent SQL script.

OpenAPI 3.1.1 published 24 paths. Core route groups are `/api/v1/auth`, `/api/v1/profile`, `/api/v1/settings`, `/api/v1/devices`, `/api/v1/spaces`, `/api/v1/tasks` and `/api/v1/inbox`.

### Verification

- .NET Release tests passed, with 5 domain, 3 application and 4 SQL Server integration tests. No tests were skipped in that run.
- TypeScript checks on both apps and all 5 Vitest tests passed. Vite built the production web application.
- Expo dependency check passed. Android, iOS and web bundles exported successfully.
- Both Playwright tests passed against the live API and a migrated SQL Server database. The React app test covered sign-up, email verification, session restore, Quick Add, Inbox, task relationships, Arabic RTL and sign-out. The Expo browser test covered sign-in, Quick Add and Inbox.
- NuGet and npm audits returned no known vulnerable dependencies for the audited graph.

### Security and operating limits

Browser refresh credentials use an HttpOnly cookie with origin checks. Native stores its refresh credential in SecureStore. Refresh rotation, expected session checks, revocation and cross-account task and space isolation are covered by automated tests. Sign-up and sign-in are rate-limited. Development verification mail is delivered to a local mailbox. Production SMTP delivery and running the Expo app on a native simulator or physical device remain unverified in this environment.

See the [README](../README.md) for configuration and local operation. The Docker Compose SQL profile is an alternative to LocalDB. Docker was unavailable in this verification environment.

Suggested commit message `feat: initialize LifeFlow foundation and core workspace`.

### Next phase

Phase 2 begins with the calendar and scheduled work. Its scope includes reminders, Islamic Life and the productivity modules listed in the [roadmap](14-development-roadmap.md).

## Phase 2 · Daily life and productivity

Implemented and verified locally on 2026-11-26. Existing Phase 1 data is upgraded by the incremental EF Core migration `20261126173723_DailyLifeAndProductivity`.

### Delivered

- Calendar on web and Expo with day, week, month and agenda views. Separate task and event entries, time blocks, overlap indicators, rescheduling, repeat patterns, daily and weekly plans, Top 3 and templates.
- SQL Server and Hangfire for reminder scheduling and delivery. In-app read state and snooze, quiet hours and vacation, and optional Web Push and Expo delivery, with delivery attempt history.
- Private Islamic Life settings, prayer time and Qibla calculation, prayer tracking, Quran goals and logs, Adhkar, Hijri dates and Ramadan. See [method and source notes](Islamic-Life.md).
- Notes, Brain Dump, resource links and private file upload/download. Owner-scoped search covers tasks, spaces, projects, goals and library content.
- Habit history, focus timers, projects, goals, milestones and vision board, motivation, reviews and analytics. Task details support tags, checklists, dependencies and completion history. Web also exposes a task board and bulk actions.

### Files and database

Planning services are in `backend/src/LifeFlow.Infrastructure/Planning/`. The feature routes are grouped under `/api/v1/calendar`, `/events`, `/reminders`, `/notifications`, `/islamic`, `/library` and `/productivity`. OpenAPI reports 86 paths. The migration adds calendar and recurrence state, reminder and push delivery state, personal content, Islamic preferences and tracking, focus and habit logs, and project and goal relationships.

The corresponding routes are wired in the React workspace and Expo Router. The web build splits feature screens into route chunks.

### Verification

- Release .NET suite passed 31 tests. This includes 12 SQL Server integration tests with no skips. Both migrations ran on clean databases and EF Core reported no pending model changes.
- A separate upgrade check seeded a Phase 1 database, applied Phase 2 and verified the original task and its version were preserved.
- TypeScript passed on both apps. Vitest passed 11 tests. The production web build succeeded.
- Expo's SDK dependency check passed and its Android, iOS and web bundles exported successfully.
- Two Playwright tests passed against the live API on a migrated SQL Server database. They covered the React and Expo browser paths, including calendar creation on both.
- NuGet and npm audits returned no known vulnerable dependencies for the tested graph.

### Deployment and remaining native checks

The local file adapter was exercised by SQL integration tests. The live S3-compatible adapter and external push delivery need provider credentials and separate smoke tests. Production malware scanning remains a provider integration point. Native installed builds and physical Android and iOS device checks are still pending. Platform share entry points and full offline sync belong to Phase 3.

Suggested commit message `feat: add daily planning and productivity modules`.

### Web redesign and private journal

The responsive web home now follows the supplied sketch with a cool blue palette, a task list, a three-field bottom sheet and a four-link menu for My sections, Week, Month and My journal. Week starts on the next configured week and Month loads statistics for the selected calendar month. Journal access requires password re-verification and a ten-minute session-bound grant. The API encrypts journal titles and text and excludes journal entries from ordinary library queries and search. Existing library storage supports the journal without a schema migration. Verification passed 32 .NET tests, 11 Vitest tests and two browser tests.

### Next phase

Phase 3 continues with offline operations and synchronization, cross-platform UX and accessibility, account export and deletion, operational readiness and controlled beta release.

## Phase 3 · Complete experience and beta release

Local implementation and verification continued on 2026-11-27.

### Delivered

- Tasks and Life Spaces work offline with account-scoped snapshots and pending changes in IndexedDB on supported browsers and encrypted SQLite configured for installed native builds. Reopening a recently verified workspace works during an interruption. Conflicts preserve drafts for review.
- The synchronization API applies mutations and records receipts atomically. Incremental pulls carry SQL row versions, task tombstones, and a recovery epoch.
- Account settings expose password-confirmed ZIP export and permanent account deletion. Export includes readable journal entries and attachments. Deletion revokes all sessions and queues attachment erasure for durable retries.
- The web build includes an offline application shell, keyboard skip navigation, and RTL layout fixes. Expo adds accessible selected tabs, native share-to-Inbox configuration, and internal beta profiles.

### Database and release verification

- The incremental migrations are `20261126214200_WorkspaceSynchronization` and `20261126215122_AccountDataErasure`.
- A dedicated Phase 2 database was seeded and upgraded. SQL Server verified the backup checksum and restored into a new test database. The original task, owner, and optimistic version survived both checks.
- The Release .NET suite passed 36 tests, including 17 SQL Server integration tests with no skips. EF Core reported no pending model changes and generated an idempotent migration script.
- The API published in Release. TypeScript checks on both clients and all 16 Vitest tests passed. The web production build and Expo exports for Android, iOS, and web succeeded. Expo validated dependencies using its bundled SDK version map after the online versions endpoint was unreachable.
- Both Playwright tests passed against the live API and a dedicated migrated SQL Server database. The production web test covered offline reload, reconnect synchronization, ZIP download, Arabic RTL, and dark mode. The Expo browser test covered sign-in, task capture, and calendar. The API published OpenAPI 3.1.1 with 93 paths.
- Expo's prebuild configuration validation confirmed the iOS share extension and disabled Android backup.
- NuGet and npm reported no known vulnerabilities for the audited dependency graphs.

### Beta release gates

The [deployment guide](15-deployment-guide.md) covers internal builds, backups, and staged release checks. Signed Android and iOS builds, installed-device checks for SQLite and share extensions, staging SMTP, push and object-storage checks, the production malware-scanning integration, and tester distribution remain pending. A separate production recovery drill needs the private bucket and Data Protection key ring.
