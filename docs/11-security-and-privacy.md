# Security and Privacy

Authenticate with ASP.NET Core Identity and signed JWTs. Refresh secrets are cryptographically random, stored only as hashes in SQL and rotated atomically. Use scoped secure HttpOnly cookies in the browser, origin checking and a required custom header for cookie-based refresh and logout. Native refresh credentials are written to SecureStore. Keep passwords, private records and tokens out of application logs.

An authenticated client includes its session ID when rotating its refresh credential. The API checks both the credential and expected session. A stale tab clears its private workspace when its session expires. Browsers with Web Locks serialize sign-in, refresh and sign-out on the same origin.

```mermaid
sequenceDiagram
  Client->>API: Login
  API->>Identity: Validate password and lockout
  API-->>Client: Access token and refresh credential
  Client->>API: Refresh
  API->>SQL: Atomically rotate credential
  API-->>Client: New token pair
```

Authorization derives the account from authentication. Ownership predicates and composite foreign keys protect personal relationships.

Account export and deletion require the current password. The ZIP contains personal records, readable journal entries, and stored attachments. It omits password hashes, refresh credentials, and push tokens. Each attachment is named by its record ID and can be matched to its original name in the library metadata.

Erasure removes the account, sessions and owned database records in one transaction. It registers attachment erasure in the same transaction and retries storage failures in the background. Local task and space snapshots are partitioned by account. Sign-out clears the snapshot and preserves pending work for a later sign-in to that account. Account erasure also clears pending work on the device that initiated it. Other devices learn of session revocation when they next contact the API. Offline export covers server records once changes have synced.
