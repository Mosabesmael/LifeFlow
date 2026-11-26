# Deployment Guide

Phase 1 supports local development with SQL Server. Use a dedicated development database. Set the connection string, signing key, allowed web origins and optional SMTP settings through configuration or environment variables. Use HTTPS for clients outside local loopback and provide a platform-trusted certificate for mobile testing. See the root README for exact commands. Release deployment and backup validation are Phase 3 work.

- `ConnectionStrings__LifeFlow` targets the SQL Server database. Apply migrations before starting the API.
- `Auth__SigningKey` holds a base64 key of at least 32 random bytes. Development bootstraps an ephemeral key when unset. Preserve the configured key across production restarts.
- `Web__Origins__0` sets an allowed web origin. Deploy the browser client and API on the same site with HTTPS for strict refresh cookies.
- `Email__Host`, `Email__Port`, `Email__From` and optional credentials configure SMTP with STARTTLS. `Email__WebBaseUrl` uses the web application's HTTPS location.
- `/health/live` tests the host and `/health/ready` checks the database connection.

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
