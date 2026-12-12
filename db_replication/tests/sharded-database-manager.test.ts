import { describe, expect, test } from "bun:test";
import type { Node, NodeRole, Shard } from "@/core/contracts/database-manager";
import type { SqlClient } from "@/core/ports/sql-client";
import type { ShardStrategy } from "@/core/contracts/shard-strategy";
import { ShardedDatabaseManager } from "@/managers/sharded-database-manager";
import { FakeSqlClient } from "./fakes";

class FirstShardStrategy implements ShardStrategy {
  shardFor(): string {
    return "shard-0";
  }
}

class LastShardStrategy implements ShardStrategy {
  shardFor(): string {
    return "shard-1";
  }
}

const node = (name: string, role: NodeRole, client: SqlClient): Node => ({ name, role, client });

describe("ShardedDatabaseManager", () => {
  const primary0 = new FakeSqlClient("p0");
  const replica0 = new FakeSqlClient("r0");
  const primary1 = new FakeSqlClient("p1");
  const shards: Shard[] = [
    { name: "shard-0", nodes: [node("db-a", "primary", primary0), node("replica-1", "replica", replica0)] },
    { name: "shard-1", nodes: [node("db-b", "primary", primary1)] },
  ];

  test("writes go to the primary of the shard chosen by the strategy", () => {
    expect(new ShardedDatabaseManager(shards, new FirstShardStrategy()).forWrite("k")).toBe(primary0);
    expect(new ShardedDatabaseManager(shards, new LastShardStrategy()).forWrite("k")).toBe(primary1);
  });

  test("strong reads use the primary even when replicas exist", () => {
    const manager = new ShardedDatabaseManager(shards, new FirstShardStrategy());
    expect(manager.forRead("k", "strong")).toBe(primary0);
  });

  test("eventual reads use a replica when one exists", () => {
    const manager = new ShardedDatabaseManager(shards, new FirstShardStrategy());
    expect(manager.forRead("k", "eventual")).toBe(replica0);
  });

  test("eventual reads fall back to the primary when a shard has no replicas", () => {
    const manager = new ShardedDatabaseManager(shards, new LastShardStrategy());
    expect(manager.forRead("k", "eventual")).toBe(primary1);
  });

  test("allForWrite and allForRead cover every shard", () => {
    const manager = new ShardedDatabaseManager(shards, new FirstShardStrategy());
    expect(manager.allForWrite()).toEqual([primary0, primary1]);
    expect(manager.allForRead("eventual")).toEqual([replica0, primary1]);
  });

  test("ping rejects when any client is down", async () => {
    const broken: Shard[] = [
      { name: "s", nodes: [node("p", "primary", primary0), node("r", "replica", new FakeSqlClient("r", false))] },
    ];
    const manager = new ShardedDatabaseManager(broken, new FirstShardStrategy());
    await expect(manager.ping()).rejects.toThrow("r is down");
  });

  test("writes go to whichever node has the primary role, whatever its name", () => {
    const swapped: Shard[] = [
      { name: "shard-0", nodes: [node("db-a", "replica", primary0), node("replica-1", "primary", replica0)] },
    ];
    const manager = new ShardedDatabaseManager(swapped, new FirstShardStrategy());
    expect(manager.forWrite("k")).toBe(replica0);
    expect(manager.forRead("k", "eventual")).toBe(primary0);
  });

  test("throws when the strategy names an unknown shard", () => {
    const unknown: ShardStrategy = { shardFor: () => "nope" };
    expect(() => new ShardedDatabaseManager(shards, unknown).forWrite("k")).toThrow('unknown shard "nope"');
  });

  test("throws when constructed without shards", () => {
    expect(() => new ShardedDatabaseManager([], new FirstShardStrategy())).toThrow();
  });
});
