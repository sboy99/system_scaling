import { describe, expect, test } from "bun:test";
import { HashShardStrategy } from "@/managers/hash-shard-strategy";

describe("HashShardStrategy", () => {
  const names = ["shard-0", "shard-1", "shard-2"];
  const strategy = new HashShardStrategy(names);

  test("returns the same shard for the same key", () => {
    expect(strategy.shardFor("user-1")).toBe(strategy.shardFor("user-1"));
  });

  test("always returns one of the configured shard names", () => {
    for (let i = 0; i < 200; i++) {
      expect(names).toContain(strategy.shardFor(`key-${i}`));
    }
  });

  test("spreads keys across every shard", () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => strategy.shardFor(`key-${i}`)));
    expect(used.size).toBe(3);
  });

  test("rejects an empty shard list", () => {
    expect(() => new HashShardStrategy([])).toThrow("at least one shard name");
  });
});
