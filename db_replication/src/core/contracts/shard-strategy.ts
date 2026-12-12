/** Decides which shard owns a key, by shard name. Swap implementations without touching the manager. */
export interface ShardStrategy {
  shardFor(key: string): string;
}
