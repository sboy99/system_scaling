# skeleton

A starter for scaling-oriented backend services: Bun + Elysia, domain-driven, class-based, with a separate layer for sharding and replication. Terms are defined in [GLOSSARY.md](./GLOSSARY.md).

## Run

```sh
bun install
bun run dev          # zero setup: in-memory SQLite shard + in-memory cache
bun test
bun run typecheck
```

- `GET /` returns `{ name, description, version, commit }`
- `GET /health` pings every database (primaries and replicas) and the cache; `200` when all are up, `503` otherwise
- `POST /users`, `GET /users/:id`, `GET /users`

Real infrastructure (two Postgres shards + Redis): `bun run infra:up`, then set `SHARDS` and `REDIS_URL` as shown in `.env.example`.

## Telemetry (opt-in)

Off by default, so `bun run dev` stays zero-setup. To see metrics and traces locally:

```sh
bun run obs:up                      # collector, Prometheus, Tempo, Grafana
OTEL_ENABLED=true bun run dev
# Grafana: http://localhost:3001 -> "Skeleton overview"; Explore -> Tempo for traces
bun run obs:down
```

Instrumentation is decorators wired in `main.ts` (`InstrumentedSqlClient` per connection, `InstrumentedDatabaseManager` for fan-outs, `InstrumentedCache`, `HttpTelemetry`) over the `Telemetry` port, so domain code is untouched. Metrics: `http.server.request.duration`, `db.client.operation.duration` (by `shard` and `role`: primary/replica), `db.fanout.size`, `cache.operation.duration`, `cache.lookups` (hit/miss). Log lines gain a `traceId` while a trace is active. Requests to unmatched routes (404) are not yet recorded in the HTTP metric.

## Layout

```
src/
  main.ts        composition root: builds and injects every dependency
  core/          interfaces only (ports, contracts) + kernel (BaseEntity, errors)
  shared/        implementations used by any domain: adapters/ and helpers/
  managers/      sharding and replication (DatabaseManager implementation)
  domains/
    user/        handler, service, repository, cache, parser, mapper, entity
    system/      GET / and GET /health
tests/
```

Dependencies point inward: `domains → core ← shared`, `managers → core`. Domains never import each other.
Per domain: Handler (HTTP) → Service (logic, depends only on interfaces) → Repository (SQL) and Cache.

## Rules this skeleton follows

- Everything is a class; no standalone functions in application code. Interfaces in `core/` are the only contracts.
- `main.ts` constructs everything and injects it through constructors (no DI container).
- Repositories receive a `DatabaseManager`, never a connection.

## Add a domain

1. Create `src/domains/<name>/` with entity, contracts, parser, repository, cache, service and handler (copy `user/`).
2. Have the handler implement `RouteProvider`.
3. Construct it in `main.ts`, add its repository to `initializables` and its handler to `buildApp([...])`.

## Scaling behaviour and trade-offs

- **Sharding**: `HashShardStrategy` maps `hash(id) mod shardCount`. Changing the shard count remaps keys, so a resharding plan is needed before changing it on live data.
- **Replication**: `SHARDS` entries may list `replicas`. Reads default to `strong` (primary). Only calls that pass `"eventual"` (user listing) may read a replica and see stale data. Replicas must be provisioned and replicated outside this project.
- **Email is not the shard key**, so `findByEmail` fans out to every shard, and the unique index only protects within one shard. Two concurrent signups with the same email can land on different shards. Fix when needed with an email → id lookup table or a shared uniqueness store.
- **Listing** fans out and caps at 100 rows per shard; there is no pagination yet.
- **Cache** is single-node, namespaced per domain (`user:{id}`); cache errors are logged and treated as misses.
- Schema is created with `CREATE TABLE IF NOT EXISTS` at boot; there is no migration tool.
