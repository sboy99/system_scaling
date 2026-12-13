# skeleton: rules for agents

Bun + Elysia starter for scaling-oriented backends. Read [GLOSSARY.md](./GLOSSARY.md) first and use its terms. [README.md](./README.md) has the layout and how to run it.

## Check your work

```sh
bun run typecheck && bun test    # both must pass; tests need no Docker
```

## Rules that are not obvious from one file

- **Everything is a class.** No standalone functions in `src/`. Constants and types may sit at module level.
- **Dependencies point inward:** `domains → core ← shared`, `managers → core`. Domains never import each other. `core/` holds interfaces and kernel only, never an implementation.
- **`src/main.ts` is the only place that constructs things.** Inject through constructors; no DI container.
- **Domain code never touches telemetry.** Instrumentation is decorators wired in `main.ts` (`Instrumented*`, `HttpTelemetry`). To measure something new, decorate at the seam, not inside a service or repository.
- **Metric names live in `src/core/kernel/metrics.ts`.** Add the name there, then use `Metrics.x`. Renaming one means updating `observability/grafana/dashboards/skeleton.json`.
- **Metric labels must be low-cardinality** (route template, shard, role, outcome). Never put ids, emails or SQL text on a metric; SQL text goes on spans only.
- **Fan-out belongs to `DatabaseManager`** (`queryAll`, `executeAll`). Repositories do not loop over shards.
- **Telemetry is opt-in** (`OTEL_ENABLED=true`). Tests and `bun run dev` must work with it off.

## Tests

- Cross the same seam callers use: `Main.app.handle(...)` for HTTP behaviour, or a module's own interface. Do not reach into private fields or cast around visibility; if you want to, extract a module (see `ShutdownSequence`).
- Never wait with `sleep`. Wait on the event (`RecordingTelemetry.observed`).
- Fakes live in `tests/fakes.ts`. A fake exists only because a seam has a second adapter.

## Known gaps

- `UserCache.invalidate` has no production caller yet; it is kept on purpose for future update/delete paths. Do not remove it as dead code.
- Unmatched routes (404) are not recorded in `http.server.request.duration`.
- `HttpTelemetry` uses Elysia's internal `app.wrap`; the span-nesting test in `tests/telemetry.test.ts` is the guard.
- Listing has no pagination; `findByEmail` fans out. See README "Scaling behaviour".
