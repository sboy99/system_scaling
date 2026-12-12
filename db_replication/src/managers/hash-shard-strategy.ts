import type { ShardStrategy } from "@/core/contracts/shard-strategy";

/**
 * Simple strategy: hash(key) mod shardCount, indexing into the shard names in config order.
 * The same key always lands on the same shard, but changing the shard count or order remaps most keys.
 * Uses `Bun.hash`, which is not guaranteed stable across Bun versions; prefer `HashRingShardStrategy` for real data.
 */
export class HashShardStrategy implements ShardStrategy {
  constructor(private readonly shardNames: readonly string[]) {
    if (shardNames.length === 0) {
      throw new Error("HashShardStrategy needs at least one shard name");
    }
  }

  shardFor(key: string): string {
    return this.shardNames[this.indexFor(key)] as string;
  }

  private indexFor(key: string): number {
    return Number(BigInt(Bun.hash(key)) % BigInt(this.shardNames.length));
  }
}
