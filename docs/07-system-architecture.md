# System Architecture

```mermaid
flowchart LR
  Web[React web] --> API[ASP.NET Core API]
  Mobile[Expo mobile] --> API
  API --> Application[Application use cases]
  Application --> Domain[Domain rules]
  API --> Infrastructure[EF Core and Identity]
  Infrastructure --> Application
  Infrastructure --> Database[(SQL Server)]
```

Domain owns invariants. Application defines contracts, queries and workflows. Infrastructure implements persistence and authentication. API owns transport, validation responses and configuration. Later modules remain in the same deployment unless a demonstrated need changes the decision.

## Planned Phase 2 integrations

```mermaid
sequenceDiagram
  Client->>API: Update a scheduled reminder
  API->>SQL: Persist reminder and outbox message
  Worker->>SQL: Claim pending delivery
  Worker->>Provider: Submit the notification
  Provider-->>Worker: Accepted or failed
  Worker->>SQL: Record the delivery attempt
```

```mermaid
sequenceDiagram
  Client->>API: Request an upload
  API->>SQL: Verify ownership and reserve storage quota
  API-->>Client: Return a short-lived upload URL
  Client->>Storage: Upload to a private object key
  Client->>API: Finalize the upload
  API->>Storage: Inspect the stored file
  API->>SQL: Activate validated metadata or reject the upload
```
