# Telemetry is opt-in and added by decorators over a port

Metrics and traces sit behind a `Telemetry` port. A no-op adapter is the default; an OpenTelemetry adapter turns on with `OTEL_ENABLED=true`. Instrumentation wraps the existing seams (`SqlClient`, `DatabaseManager`, `Cache`, the HTTP app) in decorators wired in `main.ts`, so domain code never imports telemetry. Auto-instrumentation was rejected because Bun's OpenTelemetry support is immature and it would hide which seams are measured. Calling a `Telemetry` method from services was rejected because every new domain would have to remember to do it.

## Consequences

- Removing telemetry means deleting the wiring in `main.ts`; nothing in `domains/` changes.
- Fan-out timing and per-shard timing are separate: `InstrumentedSqlClient` times each connection (labels `shard`, `role`); `InstrumentedDatabaseManager` adds one span and `db.fanout.size` per fan-out.
- Metric names are a typed catalog (`core/kernel/metrics.ts`) shared by adapters, tests and the Grafana dashboard.
- `HttpTelemetry` relies on Elysia's internal `app.wrap` to make the request span the parent of db and cache spans. An Elysia upgrade can break this; the nesting test catches it.
