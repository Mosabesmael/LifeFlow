# API Design

The REST root is /api/v1. OpenAPI is exposed in development at /openapi/v1.json. Use direct DTOs and paginated responses for collections. Errors use Problem Details. A stale version returns 409 and a missing or foreign resource returns 404.

- /register, /login, /refresh, /logout, /confirm-email, /resend-verification, /forgot-password, /reset-password and /change-password under /auth
- /profile, /settings, /devices
- /spaces, /tasks, /inbox for personal organization

Mobile sends refresh credentials in the refresh request body and stores returned tokens in SecureStore. Web uses an HttpOnly refresh cookie and keeps its access token in memory.

Task and space updates include the current `version`. Task deletion takes the version in the query string. Archive and restore operations take it in a JSON request body. Use the `view` filter for Today, Upcoming, Overdue, Unscheduled, Completed, Archived and Trash. Inbox is the space-free task collection. Once signed in, clients include the expected session ID during refresh and logout to protect the boundary between sessions.

Authenticated clients pull task and space changes from `GET /api/v1/sync` with an optional opaque `cursor`. Push one queued operation at a time to `POST /api/v1/sync/operations`. Include `operationId`, `entityId`, `kind`, and the applicable task or space payload or version. The response contains the applied record. A version conflict returns HTTP 409 and the account's current record.

`POST /api/v1/account/export` takes the current `password` and returns ZIP bytes as `application/octet-stream`. Clients save the archive as `LifeFlow-data.zip`. `POST /api/v1/account/delete` takes the current password and `confirmation: "delete"`, then revokes sessions and erases account records. These routes require authentication and share the authentication rate limit.

## Phase 2 route groups

- `/calendar` provides a bounded date-range projection, drag/reschedule writes, recurrence controls, daily and weekly plans and templates. `/events` writes event occurrences.
- `/reminders` manages the user's reminders and timing preferences. `/notifications` includes read state, snooze, push registration and vacation settings.
- `/islamic` owns prayer settings and logs, calculated days, Ramadan and Quran goals and progress.
- `/library` owns notes, drafts, resources, uploads and scoped downloads. Search includes supported modules with acting-user filters.
- `/productivity` owns habits, focus, projects, goals, motivation, reviews and analytics.
- `/tasks/{id}/details`, `/tasks/{id}/duplicate` and `/tasks/bulk` support task tools. Task lists accept project and goal filters.
