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
