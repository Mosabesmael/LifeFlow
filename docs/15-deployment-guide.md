# Deployment Guide

Use a dedicated SQL Server database for each environment. Set the connection string, signing key, allowed web origins, and SMTP settings through configuration or environment variables. Use HTTPS with platform-trusted certificates outside local loopback. See the root README for local setup.

- `ConnectionStrings__LifeFlow` targets the SQL Server database. Apply migrations before starting the API.
- `Auth__SigningKey` holds a base64 key of at least 32 random bytes. Development bootstraps an ephemeral key when unset. Preserve the configured key across production restarts.
- `Web__Origins__0` sets an allowed web origin. Deploy the browser client and API on the same site with HTTPS for strict refresh cookies.
- `Email__Host`, `Email__Port`, `Email__From` and optional credentials configure SMTP with STARTTLS. `Email__WebBaseUrl` uses the web application's HTTPS location.
- `/health/live` tests the host and `/health/ready` checks the database connection and migration state.

## Planning and notifications

- `BackgroundJobs__Enabled` controls the SQL Server Hangfire worker. It defaults to enabled except under the Testing environment. The application database principal needs permission to install the Hangfire schema at first start, or the schema should be installed by the deployment operator.
- The Hangfire dashboard is disabled by default. Enable it with `BackgroundJobs__ShowDashboard=true`, set an operator's account GUID through `BackgroundJobs__Operators__0`, and authenticate requests with an active bearer token.
- In-app reminders use SQL Server and the worker. Web push needs `Push__WebSubject`, `Push__WebPublicKey` and `Push__WebPrivateKey` and a secure browser context.
- Native push uses `Push__ExpoProjectId` and, when required by the project's Expo push security settings, `Push__ExpoAccessToken`. Provision APNs or FCM credentials in a compatible Expo development or release build. Native and web users grant permission and register each device from Notifications Settings.

## Private library

Persist and protect the ASP.NET Core Data Protection key ring when moving an installation or using multiple API instances. The private journal encrypts its titles and text with these keys. Keep retained keys available so existing entries remain readable.

- Development and Testing use a local directory under `.lifeflow-library` in the API content root by default. Keep that directory private and outside any static file mount.
- Configure `Library__S3__Endpoint`, `Library__S3__Bucket`, `Library__S3__Region`, `Library__S3__AccessKeyId` and `Library__S3__SecretAccessKey` for deployments. A deployment using temporary credentials can also set `Library__S3__SessionToken`.
- `Library__MaxUploadBytes` and `Library__QuotaBytes` set upload and account limits. Production scanning is an integration point. Configure a scanner when deploying to untrusted users.

## Release and invite-only beta

1. Run the Release .NET suite with `LIFEFLOW_TEST_SQL` set to a test instance. Run `deployment/Test-ReleaseDatabase.ps1` with LocalDB to test a seeded Phase 2 upgrade and an actual SQL backup restore. Run `deployment/Test-Browser.ps1 -IncludeExpo -UseEdge -ProductionWeb` and the frontend TypeScript and Vitest checks.
2. Generate and review the EF Core idempotent migration SQL script. Back up staging before applying it. Apply migrations separately from application startup and wait for `/health/ready` to return 200.
3. Publish the Release API and build the web app with `VITE_API_ORIGIN` set to the HTTPS API origin. Serve the web app at the web origin root with SPA fallback and route `/api` and `/health` separately. Revalidate `index.html` and `lifeflow-sw.js` so clients discover releases. Cache hashed assets with long expiration.
4. Use a dedicated staging API, database, mail service, and private object bucket. Set `EXPO_PUBLIC_API_URL` in the configured EAS environment and use the `beta` profile under `frontend/apps/mobile` to create internal builds. Enable the iOS App Group and sign the share extension along with the host app. Use the beta distribution access controls and share the build with invited testers.
5. On installed Android and iOS builds, check sign-in, remote device revocation, Arabic RTL, English LTR, secure refresh, offline capture, reconnection, share-to-Inbox, and saving the export ZIP. Verify SMTP, S3 upload/download/erasure, scanning, and web and native push against the staging providers before inviting testers.

## Backup and recovery

Back up SQL Server, the private object bucket, and the Data Protection key ring as one recovery set. Keep encryption and access controls on backup copies and record their retention period. Keep the signing and provider credentials in the deployment secret store.

Restore into an isolated environment and confirm the task, session, attachment, and journal paths. Use a separate object bucket for a restore drill. If a database is restored to an earlier point, review erasure requests applied after the backup and rotate `Workspace__SyncEpoch` to a new GUID across API instances before serving traffic. Retire expired backups according to the retention policy.
