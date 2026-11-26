# ADR 0003 · Durable scheduling and private storage

Status: Accepted

Calendar events are separate from tasks. Each repeating source stores a template snapshot, an IANA time zone and an occurrence cursor. A unique series/date constraint protects generation. A future-series change preserves the selected occurrence and closes the prior series.

The reminder row and source changes save in one SQL Server transaction. Hangfire runs recurring maintenance and due-delivery jobs. The in-app feed and per-device dispatch records save together. Delivery attempts track provider acceptance and failures. The worker retries explicit transient provider responses with backoff and records interrupted sends as uncertain failures. Browser and mobile push carry a generic preview.

The private library stores metadata and ownership in SQL Server. Development and tests use a workspace-local file provider. Deployments may configure the S3-compatible provider. Authorization grants short-lived, scoped download access. The API validates size and allowed file contents and supports a deployable malware scanning adapter.
