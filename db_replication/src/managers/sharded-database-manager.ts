import type {
  Consistency,
  DatabaseManager,
  Shard,
} from "@/core/contracts/database-manager";
import type { ShardStrategy } from "@/core/contracts/shard-strategy";
import type { SqlClient } from "@/core/ports/sql-client";

function primaryOf(shard: Shard): SqlClient {
  const primary = shard.nodes.find((node) => node.role === "primary");
  if (!primary) throw new Error(`Shard "${shard.name}" has no primary node`);
  return primary.client;
}

function replicasOf(shard: Shard): SqlClient[] {
  return shard.nodes.filter((node) => node.role === "replica").map((node) => node.client);
}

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
    return primaryOf(this.shardFor(key));
  }

  forRead(key: string, consistency: Consistency = "strong"): SqlClient {
    return this.readerOf(this.shardFor(key), consistency);
  }

  allForWrite(): readonly SqlClient[] {
    return this.shards.map(primaryOf);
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
    const name = this.strategy.shardFor(key);
    const shard = this.shards.find((candidate) => candidate.name === name);
    if (!shard) throw new Error(`Shard strategy returned unknown shard "${name}"`);
    return shard;
  }

  private readerOf(shard: Shard, consistency: Consistency): SqlClient {
    const replicas = replicasOf(shard);
    if (consistency === "strong" || replicas.length === 0) return primaryOf(shard);
    const replica = replicas[this.replicaCursor++ % replicas.length];
    return replica ?? primaryOf(shard);
  }

  private everyClient(): SqlClient[] {
    return this.shards.flatMap((shard) => shard.nodes.map((node) => node.client));
  }
}
