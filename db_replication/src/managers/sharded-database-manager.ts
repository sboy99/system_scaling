import type {
  Consistency,
  DatabaseManager,
  Node,
  Shard,
} from "@/core/contracts/database-manager";
import type { ShardStrategy } from "@/core/contracts/shard-strategy";
import type { Logger } from "@/core/ports/logger";
import type { SqlClient } from "@/core/ports/sql-client";

function addressOf(shard: Shard, node: Node): string {
  return `${shard.name}/${node.name}`;
}

function primaryOf(shard: Shard): Node {
  const primary = shard.nodes.find((node) => node.role === "primary");
  if (!primary) throw new Error(`Shard "${shard.name}" has no primary node`);
  return primary;
}

function replicasOf(shard: Shard): Node[] {
  return shard.nodes.filter((node) => node.role === "replica");
}

async function withAddress(action: string, address: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${action} failed for ${address}: ${reason}`, { cause: error });
  }
}

type NodeAction = "ping" | "close";

interface ShardNode {
  readonly shard: Shard;
  readonly node: Node;
}

function runOnNode(action: NodeAction, { shard, node }: ShardNode): Promise<void> {
  return withAddress(action, addressOf(shard, node), () => node.client[action]());
}

export class ShardedDatabaseManager implements DatabaseManager {
  private replicaCursor = 0;

  constructor(
    private readonly shards: readonly Shard[],
    private readonly strategy: ShardStrategy,
    private readonly logger: Logger,
  ) {
    if (shards.length === 0) {
      throw new Error("ShardedDatabaseManager needs at least one shard");
    }
  }

  forWrite(key: string): SqlClient {
    const shard = this.shardFor(key);
    return this.routed("write", shard, primaryOf(shard));
  }

  forRead(key: string, consistency: Consistency = "strong"): SqlClient {
    const shard = this.shardFor(key);
    return this.routed("read", shard, this.readerOf(shard, consistency));
  }

  allForWrite(): readonly SqlClient[] {
    return this.shards.map((shard) => primaryOf(shard).client);
  }

  allForRead(consistency: Consistency = "strong"): readonly SqlClient[] {
    return this.shards.map((shard) => this.readerOf(shard, consistency).client);
  }

  async ping(): Promise<void> {
    await Promise.all(this.everyNode().map((target) => runOnNode("ping", target)));
  }

  async close(): Promise<void> {
    await Promise.all(this.everyNode().map((target) => runOnNode("close", target)));
  }

  private shardFor(key: string): Shard {
    const name = this.strategy.shardFor(key);
    const shard = this.shards.find((candidate) => candidate.name === name);
    if (!shard) throw new Error(`Shard strategy returned unknown shard "${name}"`);
    return shard;
  }

  private routed(operation: "read" | "write", shard: Shard, node: Node): SqlClient {
    this.logger.info(`Routed ${operation} to ${addressOf(shard, node)}`);
    return node.client;
  }

  private readerOf(shard: Shard, consistency: Consistency): Node {
    const replicas = replicasOf(shard);
    if (consistency === "strong" || replicas.length === 0) return primaryOf(shard);
    const replica = replicas[this.replicaCursor++ % replicas.length];
    return replica ?? primaryOf(shard);
  }

  private everyNode(): ShardNode[] {
    return this.shards.flatMap((shard) => shard.nodes.map((node) => ({ shard, node })));
  }
}
