# Database Design

```mermaid
erDiagram
  ApplicationUser ||--|| UserSettings : configures
  ApplicationUser ||--o{ UserSession : authorizes
  ApplicationUser ||--o{ LifeSpace : owns
  ApplicationUser ||--o{ TaskItem : owns
  LifeSpace o|--o{ LifeSpace : contains
  LifeSpace o|--o{ TaskItem : groups
  TaskItem o|--o{ TaskItem : contains
```

Use composite owner and entity foreign keys for spaces and tasks. Update syncable entities with numeric optimistic concurrency versions. Preserve soft-deleted task rows for recovery and eventual sync. Calendar-only dates use SQL date. Audit timestamps and scheduled instants use UTC.
