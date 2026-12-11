import type { ShardStrategy } from "@/core/contracts/shard-strategy";

/** Stable hash(key) mod shardCount: the same key always lands on the same shard. */
export class HashShardStrategy implements ShardStrategy {
  shardIndex(key: string, shardCount: number): number {
    const hash = BigInt(Bun.hash(key));
    return Number(hash % BigInt(shardCount));
  }
}
