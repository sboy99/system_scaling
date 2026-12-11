import { describe, expect, test } from "bun:test";
import { HashShardStrategy } from "@/managers/hash-shard-strategy";

describe("HashShardStrategy", () => {
  const strategy = new HashShardStrategy();

  test("returns the same shard for the same key", () => {
    expect(strategy.shardIndex("user-1", 4)).toBe(strategy.shardIndex("user-1", 4));
  });

  test("always returns an index within the shard count", () => {
    for (let i = 0; i < 200; i++) {
      const index = strategy.shardIndex(`key-${i}`, 3);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(3);
    }
  });

  test("spreads keys across every shard", () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => strategy.shardIndex(`key-${i}`, 3)));
    expect(used.size).toBe(3);
  });
});
