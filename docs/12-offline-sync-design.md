# Offline Synchronization Design

Phase 1 reserves GUIDs, UTC timestamps, soft deletion for tasks, explicit versions and owner indexes. The offline implementation is planned for Phase 3. Store snapshots and queued operations in IndexedDB on web and SQLite on mobile. Each operation carries a client-generated operation ID and base entity version. The API processes it idempotently and returns conflict details for a stale base. Use a monotonic server cursor to fetch changes and tombstones when syncing.

```mermaid
sequenceDiagram
  Client->>Local: Save operation and optimistic record
  Client->>API: Push operation with base version
  API-->>Client: Accepted version or conflict
  Client->>API: Pull after last cursor
  API-->>Client: Changes, tombstones and next cursor
```
