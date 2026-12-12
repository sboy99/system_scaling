# Consistent hashing with explicit shard names from day one

Keys are matched to shards with consistent hashing, not `hash(key) mod shardCount`. Each shard has a name chosen in config, and that name is its permanent place on the ring. Modulo was rejected because it makes shard order the identity: reordering or adding a shard remaps most keys. The cost is that renaming a shard moves its data, so a shard name must never change casually.

## Consequences

- Each shard takes 128 points on the ring, placed by SHA-256 truncated to 64 bits (`shardName#0` to `shardName#127`). The hash is pinned deliberately: `Bun.hash` does not promise stable output across Bun versions, and a changed hash would silently remap every key.
- Nodes are named in config too, and their names carry no meaning. A node's `role` (primary or replica) is the only source of truth, so promoting a node means changing its `role`, with no rename. Exactly one node per shard must be primary.
- Promotion itself is not built: roles are declared in config and changed by an operator.
