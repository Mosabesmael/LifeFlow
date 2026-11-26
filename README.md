# LifeFlow

LifeFlow is a private personal workspace with tasks, an Inbox and Life Spaces. The first phase includes an ASP.NET Core API, a responsive React app and Expo screens for Android and iOS. Arabic and English use shared translations.

Phase 2 adds the Calendar, recurring tasks and events, reminders and notifications, Islamic Life, the private Library, and Productivity. See [Phase 2 status](docs/16-project-status.md#phase-2--daily-life-and-productivity) and [Islamic Life calculations and sources](docs/Islamic-Life.md).

## Prerequisites

- .NET 10 SDK and a Node.js version supported by Expo SDK 58. Use Node.js 22.13 or newer.
- SQL Server LocalDB on Windows, or SQL Server Developer Edition. The root Docker Compose file provides a local SQL Server option.
- npm. Use `npm ci` from the frontend workspace to install the locked dependencies.

## Start the backend and web on Windows

Run the following from the repository root in PowerShell. If you use a SQL Server instance other than LocalDB, set `ConnectionStrings__LifeFlow` before running the migration and starting the API.

```powershell
dotnet tool restore
sqllocaldb start MSSQLLocalDB
dotnet ef database update --project backend/src/LifeFlow.Infrastructure --startup-project backend/src/LifeFlow.API
dotnet run --project backend/src/LifeFlow.API
```

In another terminal from the repository root:

```powershell
Set-Location frontend
npm ci
npm run dev:web
```

Open [the local web app](http://localhost:5173). Register, then open the recent message in `backend/src/LifeFlow.API/.lifeflow-mail/` and follow the verification link. The local mailbox is enabled only in Development and Testing when SMTP is unconfigured. The API is on [localhost port 5080](http://localhost:5080/health/ready) with [development OpenAPI](http://localhost:5080/openapi/v1.json).

Apply pending EF Core migrations before starting the Phase 2 API. The development host starts Hangfire on the same SQL Server instance. Its schema is managed by Hangfire. To run a development host without the background worker, set `BackgroundJobs__Enabled=false`. See the [deployment guide](docs/15-deployment-guide.md) for local library storage and optional push channels.

For Docker, create a root `.env` with `LIFEFLOW_SQL_PASSWORD`, run `docker compose up -d sql`, and set `ConnectionStrings__LifeFlow` with the same password and server `localhost,1433`. Use a fresh database for development.

## Run the Expo client

```powershell
Set-Location frontend
npm ci
npm run dev:mobile
```

The Android emulator defaults to `http://10.0.2.2:5080`. The iOS simulator on a Mac and Expo web use `http://localhost:5080`. A physical device needs `EXPO_PUBLIC_API_URL` set in `frontend/apps/mobile/.env.local` to a reachable HTTPS API with a certificate the device trusts. Use an Expo development build compatible with SDK 58. Local dev builds and the emulator are distinct from signed native release builds.

Run `npx expo run:android` from `frontend/apps/mobile` if the Android SDK and an emulator are available. Run `npx expo run:ios` from that directory on macOS with Xcode and an iOS simulator.

## Verify

```powershell
$env:LIFEFLOW_TEST_SQL = 'Server=(localdb)\MSSQLLocalDB;Integrated Security=true;TrustServerCertificate=true'
dotnet test backend/LifeFlow.slnx
dotnet ef migrations has-pending-model-changes --project backend/src/LifeFlow.Infrastructure --startup-project backend/src/LifeFlow.API

Push-Location frontend
npm run check
npm test
npm run build:web
npm run bundle -w @lifeflow/mobile
Pop-Location
```

Use `deployment/Test-Browser.ps1 -IncludeExpo -UseEdge` on Windows for browser tests with Edge. Omit `-UseEdge` to use Playwright Chromium after installing it with `npx playwright install chromium` in the frontend workspace. The script applies the migration to a new, temporary database, exercises the real API and removes the test database afterward. The regular integration test suite uses its own disposable SQL Server database.

See the [project status](docs/16-project-status.md), [roadmap](docs/14-development-roadmap.md), [architecture](docs/07-system-architecture.md) and [learning guide](docs/17-learning-guide.md).
