# Offline Synchronization Design

The web and Expo clients store tasks, Life Spaces and pending changes in IndexedDB on supported browsers and encrypted SQLite on installed native builds. The queue is partitioned by account. A device can reopen its most recently verified workspace during an interruption for up to 24 hours, bounded by the server session expiry. Reconnection verifies the same session before sending drafts. The browser service worker caches the public application shell and keeps authenticated API responses out of its cache.

Each operation carries a client-generated ID and the entity's version. The entity write and its receipt commit in the same SQL transaction. Retrying the same payload returns the stored response. A stale version returns the current server record. Clients preserve the draft and offer a choice to discard it or retry it against the returned version. Other rejected drafts can be discarded before the queue continues.

SQL Server assigns a row version to each task and space write. Pull requests use the minimum active row version as the exclusive upper bound so a transaction that commits later cannot be skipped. Task tombstones carry `deletedAt` and stay in the snapshot for Trash and Restore. Other modules use their normal online routes.

The cursor includes a deployment epoch. After a database restore to an earlier point, rotate `Workspace__SyncEpoch` to a new GUID on every API instance before opening traffic. Clients refresh their snapshot and review previously queued changes that reference the old epoch.

```mermaid
sequenceDiagram
  Client->>Local: Save operation and optimistic record
  Client->>API: Push operation with base version
  API-->>Client: Accepted version or conflict
  Client->>API: Pull after last cursor
  API-->>Client: Changes, tombstones and next cursor
```
