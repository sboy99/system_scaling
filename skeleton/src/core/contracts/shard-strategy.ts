/** Decides which shard owns a key. Swap implementations without touching the manager. */
export interface ShardStrategy {
  shardIndex(key: string, shardCount: number): number;
}
