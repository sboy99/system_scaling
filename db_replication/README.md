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

Real infrastructure (two Postgres shards + Redis): `bun run infra:up` starts the compose services `shard-0`, `shard-1` and `redis`. Then set `SHARDS` and `REDIS_URL` as shown in `.env.example`:

```sh
SHARDS='[{"name":"shard-0","nodes":[{"name":"db-a","url":"postgres://app:app@localhost:5433/app","role":"primary"}]},{"name":"shard-1","nodes":[{"name":"db-b","url":"postgres://app:app@localhost:5434/app","role":"primary"}]}]'
REDIS_URL=redis://localhost:6380
```

Shard and node names use lowercase letters, digits and hyphens. Renaming a shard moves its data on the hash ring.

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
3. Construct it in `main.ts` and add the handler to `buildApp([...])`.

## Scaling behaviour and trade-offs

- **Sharding**: `HashRingShardStrategy` places each shard on a consistent-hash ring (128 points per shard, SHA-256) by name. Adding a shard moves only about 1/N of keys, shard order in config does not matter, and renaming a shard moves its data.
- **Replication**: Each `SHARDS` entry has named `nodes`, each with a `role` of `primary` or `replica` (exactly one primary per shard). Reads default to `strong` (primary). Only calls that pass `"eventual"` (user listing) may read a replica and see stale data. Replicas must be provisioned and replicated outside this project.
- **Email is not the shard key**, so `findByEmail` fans out to every shard, and the unique index only protects within one shard. Two concurrent signups with the same email can land on different shards. Fix when needed with an email → id lookup table or a shared uniqueness store.
- **Listing** fans out and caps at 100 rows per shard; there is no pagination yet.
- **Cache** is single-node, namespaced per domain (`user:{id}`); cache errors are logged and treated as misses.
- **Migrations** live in `migrations/NNNN_name.{up,down}.sql` and are applied per primary at boot (inside a transaction each; a failing shard is retried on the next run). Run them by hand with `bun run migrate up`, or `bun run migrate down <version> --yes` to roll back (destructive, so `--yes` is required). Concurrent starters are safe: a lost race is detected and ignored. Each file runs as one `execute` call, so keep multi-statement scripts to what your driver accepts.
