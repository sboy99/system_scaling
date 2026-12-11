import type {
  Consistency,
  DatabaseManager,
  Shard,
} from "@/core/contracts/database-manager";
import type { ShardStrategy } from "@/core/contracts/shard-strategy";
import type { SqlClient } from "@/core/ports/sql-client";

export class ShardedDatabaseManager implements DatabaseManager {
  private replicaCursor = 0;

  constructor(
    private readonly shards: readonly Shard[],
    private readonly strategy: ShardStrategy,
  ) {
    if (shards.length === 0) {
      throw new Error("ShardedDatabaseManager needs at least one shard");
    }
  }

  forWrite(key: string): SqlClient {
    return this.shardFor(key).primary;
  }

  forRead(key: string, consistency: Consistency = "strong"): SqlClient {
    return this.readerOf(this.shardFor(key), consistency);
  }

  allPrimaries(): readonly SqlClient[] {
    return this.shards.map((shard) => shard.primary);
  }

  allForRead(consistency: Consistency = "strong"): readonly SqlClient[] {
    return this.shards.map((shard) => this.readerOf(shard, consistency));
  }

  async ping(): Promise<void> {
    await Promise.all(this.everyClient().map((client) => client.ping()));
  }

  async close(): Promise<void> {
    await Promise.all(this.everyClient().map((client) => client.close()));
  }

  private shardFor(key: string): Shard {
    const index = this.strategy.shardIndex(key, this.shards.length);
    console.log("Shard No: ", index);
    const shard = this.shards[index];
    if (!shard)
      throw new Error(`Shard strategy returned invalid index ${index}`);
    return shard;
  }

  private readerOf(shard: Shard, consistency: Consistency): SqlClient {
    if (consistency === "strong" || shard.replicas.length === 0)
      return shard.primary;
    const replica =
      shard.replicas[this.replicaCursor++ % shard.replicas.length];
    return replica ?? shard.primary;
  }

  private everyClient(): SqlClient[] {
    return this.shards.flatMap((shard) => [shard.primary, ...shard.replicas]);
  }
}
