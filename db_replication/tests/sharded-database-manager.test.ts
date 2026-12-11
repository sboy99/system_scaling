import { describe, expect, test } from "bun:test";
import type { ShardStrategy } from "@/core/contracts/shard-strategy";
import { ShardedDatabaseManager } from "@/managers/sharded-database-manager";
import { FakeSqlClient } from "./fakes";

class FirstShardStrategy implements ShardStrategy {
  shardIndex(): number {
    return 0;
  }
}

class LastShardStrategy implements ShardStrategy {
  shardIndex(_key: string, count: number): number {
    return count - 1;
  }
}

describe("ShardedDatabaseManager", () => {
  const primary0 = new FakeSqlClient("p0");
  const replica0 = new FakeSqlClient("r0");
  const primary1 = new FakeSqlClient("p1");
  const shards = [
    { primary: primary0, replicas: [replica0] },
    { primary: primary1, replicas: [] },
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

  test("allPrimaries and allForRead cover every shard", () => {
    const manager = new ShardedDatabaseManager(shards, new FirstShardStrategy());
    expect(manager.allPrimaries()).toEqual([primary0, primary1]);
    expect(manager.allForRead("eventual")).toEqual([replica0, primary1]);
  });

  test("ping rejects when any client is down", async () => {
    const broken = [{ primary: primary0, replicas: [new FakeSqlClient("r", false)] }];
    const manager = new ShardedDatabaseManager(broken, new FirstShardStrategy());
    await expect(manager.ping()).rejects.toThrow("r is down");
  });

  test("throws when constructed without shards", () => {
    expect(() => new ShardedDatabaseManager([], new FirstShardStrategy())).toThrow();
  });
});
