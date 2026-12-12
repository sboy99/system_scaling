# Database manager: naming and consistent hashing

Status: proposed. Related: [ADR 0001](../adr/0001-consistent-hashing-with-explicit-shard-names.md), [GLOSSARY](../../GLOSSARY.md).

## Goal

Every Shard and Node the database manager owns has a stable, user-chosen name that appears in config, logs and errors. Keys are matched to shards with consistent hashing, so a shard's name (not its position) decides where its data lives.

## Out of scope

- Moving config out of `.env` (stays as is; `SHARDS` remains a JSON string).
- Promoting a Replica at runtime. Roles are declared in config and changed by an operator.
- Weighted shards, rebalancing or moving data when shards change.

## Config

`SHARDS` is a JSON array. The old `primary`/`replicas` shape is removed with no compatibility shim.

```
SHARDS=[
  {"name":"shard-0","nodes":[
    {"name":"db-a","url":"postgres://app:app@localhost:5433/sh0","role":"primary"},
    {"name":"replica-1","url":"postgres://app:app@localhost:5435/sh0","role":"replica"}
  ]}
]
```

Default when unset: one shard `default` with one primary node `default-db` at `sqlite://:memory:`.

### Validation (fail fast at startup, error names the offending entry)

| Rule | Detail |
|---|---|
| Name format | Shard and node names match `^[a-z0-9]+(-[a-z0-9]+)*$` |
| Shard names | Unique across the config |
| Node names | Unique within their shard |
| Role | Each node has `role` of `primary` or `replica` |
| Primary count | Exactly one `primary` per shard |
| At least one shard | Empty `SHARDS` is rejected |

A node's name carries no meaning. A node called `replica-1` with `role: "primary"` is the primary. The `role` field is the only source of truth.

## Model (`core`)

- `Node`: `{ name, role, client }`, readonly. `SqlClient` does not know its name.
- `Shard`: `{ name, nodes }`, readonly. A role change builds a new `Shard`; nothing is mutated.
- Address used in logs and errors: `shard/node`, e.g. `shard-0/db-a`.

## Routing

- `ShardStrategy` changes from `shardIndex(key, count)` to returning the owning **shard name** for a key.
- `HashRingShardStrategy` replaces `HashShardStrategy`. Each shard takes 128 points, placed by hashing `shardName#0` ... `shardName#127`. A key goes to the first point at or after its own hash, wrapping around.
- Hash: SHA-256 via `node:crypto`, first 8 bytes as an unsigned 64-bit integer. Not `Bun.hash`, which is not stable across versions.
- Adding or removing a shard moves only the keys that land on its points. Order of shards in config does not matter.

## Manager interface

- `forWrite(key)`, `forRead(key, consistency?)`, `allForRead(consistency?)` unchanged.
- `allPrimaries()` is renamed `allForWrite()`.
- `Consistency` unchanged: `strong` reads the primary, `eventual` may read a replica.
- The variable `databases` (in `UserRepository`, `Migrator`, `main.ts`) is renamed `databaseManager`.

## Where names appear

- The log line replacing `console.log("Shard No: ", index)`, via the `Logger` port, showing the chosen `shard/node`.
- `ping` and `close` failures wrapped with the failing node's address.
- The manager's invalid-shard error.
- Compose service names match shard names; `.env.example` documents the rules and warns that renaming a shard moves its data.

## Tests

- Ring: same key always maps to the same shard; shard order in config does not change the mapping; adding a shard moves only a minority of keys (roughly 1/N); the pinned hash gives fixed known outputs for fixed inputs.
- Config: each validation rule above rejects bad input with a message naming the entry; the default config loads.
- Manager: `forWrite` returns the primary of the owning shard; a promoted node (role changed in config) is returned for writes with no name change; errors and logs use `shard/node` addresses.
- Update existing tests (`sharded-database-manager`, `hash-shard-strategy`, `migrator`, `app`, `tests/fakes.ts`) to the new shapes.
