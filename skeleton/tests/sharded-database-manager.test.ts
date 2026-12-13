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

  test("queryAll merges rows from the primary of every shard when reads are strong", async () => {
    // Arrange
    const first = new FakeSqlClient("p0", true, [{ id: "a" }]);
    const second = new FakeSqlClient("p1", true, [{ id: "b" }]);
    const manager = new ShardedDatabaseManager(
      [
        { primary: first, replicas: [new FakeSqlClient("r0", true, [{ id: "stale" }])] },
        { primary: second, replicas: [] },
      ],
      new FirstShardStrategy(),
    );

    // Act
    const rows = await manager.queryAll("SELECT 1");

    // Assert
    expect(rows).toEqual([{ id: "a" }, { id: "b" }]);
  });

  test("queryAll reads replicas when eventual and one exists", async () => {
    // Arrange
    const manager = new ShardedDatabaseManager(
      [
        { primary: new FakeSqlClient("p0", true, [{ id: "p" }]), replicas: [new FakeSqlClient("r0", true, [{ id: "r" }])] },
        { primary: new FakeSqlClient("p1", true, [{ id: "q" }]), replicas: [] },
      ],
      new FirstShardStrategy(),
    );

    // Act
    const rows = await manager.queryAll("SELECT 1", [], "eventual");

    // Assert
    expect(rows).toEqual([{ id: "r" }, { id: "q" }]);
  });

  test("queryAll rejects when any shard fails", async () => {
    // Arrange
    const failing = new FakeSqlClient("p1");
    failing.query = async () => {
      throw new Error("shard 1 failed");
    };
    const manager = new ShardedDatabaseManager(
      [{ primary: primary0, replicas: [] }, { primary: failing, replicas: [] }],
      new FirstShardStrategy(),
    );

    // Act + Assert
    await expect(manager.queryAll("SELECT 1")).rejects.toThrow("shard 1 failed");
  });

  test("executeAll runs the statement on every primary and reports the shard count", async () => {
    // Arrange
    const first = new FakeSqlClient("p0");
    const second = new FakeSqlClient("p1");
    const manager = new ShardedDatabaseManager(
      [{ primary: first, replicas: [] }, { primary: second, replicas: [] }],
      new FirstShardStrategy(),
    );

    // Act
    await manager.executeAll("CREATE TABLE t");

    // Assert
    expect(first.executed).toEqual(["CREATE TABLE t"]);
    expect(second.executed).toEqual(["CREATE TABLE t"]);
    expect(manager.shardCount).toBe(2);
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
