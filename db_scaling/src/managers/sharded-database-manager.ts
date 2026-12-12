import type {
  Consistency,
  DatabaseManager,
  Node,
  Shard,
} from "@/core/contracts/database-manager";
import type { ShardStrategy } from "@/core/contracts/shard-strategy";
import type { Logger } from "@/core/ports/logger";
import type { SqlClient } from "@/core/ports/sql-client";

type NodeAction = "ping" | "close";

interface ShardNode {
  readonly shard: Shard;
  readonly node: Node;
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
    return this.routed("write", shard, this.primaryOf(shard));
  }

  forRead(key: string, consistency: Consistency = "strong"): SqlClient {
    const shard = this.shardFor(key);
    return this.routed("read", shard, this.readerOf(shard, consistency));
  }

  allForWrite(): readonly SqlClient[] {
    return this.shards.map((shard) => this.primaryOf(shard).client);
  }

  allForRead(consistency: Consistency = "strong"): readonly SqlClient[] {
    return this.shards.map((shard) => this.readerOf(shard, consistency).client);
  }

  async ping(): Promise<void> {
    await Promise.all(this.everyNode().map((target) => this.runOnNode("ping", target)));
  }

  async close(): Promise<void> {
    await Promise.all(this.everyNode().map((target) => this.runOnNode("close", target)));
  }

  private shardFor(key: string): Shard {
    const name = this.strategy.shardFor(key);
    const shard = this.shards.find((candidate) => candidate.name === name);
    if (!shard) throw new Error(`Shard strategy returned unknown shard "${name}"`);
    return shard;
  }

  private routed(operation: "read" | "write", shard: Shard, node: Node): SqlClient {
    this.logger.info(`Routed ${operation} to ${this.addressOf(shard, node)}`);
    return node.client;
  }

  private readerOf(shard: Shard, consistency: Consistency): Node {
    const replicas = this.replicasOf(shard);
    if (consistency === "strong" || replicas.length === 0) return this.primaryOf(shard);
    const replica = replicas[this.replicaCursor++ % replicas.length];
    return replica ?? this.primaryOf(shard);
  }

  private everyNode(): ShardNode[] {
    return this.shards.flatMap((shard) => shard.nodes.map((node) => ({ shard, node })));
  }

  /** Address used in logs and errors: `shard/node`, e.g. `shard-0/db-a`. */
  private addressOf(shard: Shard, node: Node): string {
    return `${shard.name}/${node.name}`;
  }

  /** The node whose `role` is `primary`. The role is the only source of truth; the node's name is irrelevant. */
  private primaryOf(shard: Shard): Node {
    const primary = shard.nodes.find((node) => node.role === "primary");
    if (!primary) throw new Error(`Shard "${shard.name}" has no primary node`);
    return primary;
  }

  /** Every node whose `role` is `replica`, in config order. May be empty. */
  private replicasOf(shard: Shard): Node[] {
    return shard.nodes.filter((node) => node.role === "replica");
  }

  /** Runs `ping` or `close` on one node, wrapping any failure with the node's `shard/node` address. */
  private async runOnNode(action: NodeAction, { shard, node }: ShardNode): Promise<void> {
    const address = this.addressOf(shard, node);
    try {
      await node.client[action]();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${action} failed for ${address}: ${reason}`, { cause: error });
    }
  }
}
