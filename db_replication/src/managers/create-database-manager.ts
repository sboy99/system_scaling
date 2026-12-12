import type { DatabaseManager, Shard } from "@/core/contracts/database-manager";
import type { Logger } from "@/core/ports/logger";
import { SqlClientFactory } from "@/shared/adapters/sql-client-factory";
import type { ConfigService } from "@/shared/helpers/config-service";
import type { ShardsConfig } from "@/shared/helpers/shards-config";
import { HashRingShardStrategy } from "./hash-ring-shard-strategy";
import { ShardedDatabaseManager } from "./sharded-database-manager";

type ShardConfig = ShardsConfig[number];

function buildShard(factory: SqlClientFactory, shard: ShardConfig): Shard {
  return {
    name: shard.name,
    nodes: shard.nodes.map((node) => ({
      name: node.name,
      role: node.role,
      client: factory.create(node.url),
    })),
  };
}

function strategyFor(shards: readonly Shard[]): HashRingShardStrategy {
  return new HashRingShardStrategy(shards.map((shard) => shard.name));
}

/** Single place that turns `SHARDS` config into a database manager (server and CLI share it). */
export function createDatabaseManager(config: ConfigService, logger: Logger): DatabaseManager {
  const factory = new SqlClientFactory();
  const shards = config.get("SHARDS").map((shard) => buildShard(factory, shard));
  return new ShardedDatabaseManager(shards, strategyFor(shards), logger);
}
