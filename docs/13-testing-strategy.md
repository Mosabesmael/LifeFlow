# Testing Strategy

Use xUnit for task and space rules and ASP.NET Core integration tests for authentication, token rotation, data isolation and CRUD. Apply migrations and exercise the API against a dedicated SQL Server test database. Check web type safety, the production build and a browser flow. Check Expo type safety and produce Android and iOS JavaScript bundles. Verify on real devices when available. Track results and skipped tests in [project status](16-project-status.md).
