import { describe, expect, test } from "bun:test";
import { HashRingShardStrategy } from "@/managers/hash-ring-shard-strategy";

const SHARDS = ["shard-0", "shard-1", "shard-2"];
const KEYS = Array.from({ length: 1000 }, (_, i) => `key-${i}`);

const PINNED_KEYS = ["user-1", "user-2", "alice", "bob", "order-42", "0190a1b2-0000-7000-8000-000000000000"];
const PINNED: Record<string, string> = {
  "user-1": "shard-0",
  "user-2": "shard-0",
  alice: "shard-2",
  bob: "shard-1",
  "order-42": "shard-1",
  "0190a1b2-0000-7000-8000-000000000000": "shard-2",
};

const assign = (names: readonly string[]) => {
  const strategy = new HashRingShardStrategy(names);
  return KEYS.map((key) => strategy.shardFor(key));
};

describe("HashRingShardStrategy", () => {
  test("returns the same shard for the same key", () => {
    const strategy = new HashRingShardStrategy(SHARDS);
    expect(strategy.shardFor("user-1")).toBe(strategy.shardFor("user-1"));
  });

  test("returns only configured shard names and uses every shard", () => {
    const used = new Set(assign(SHARDS));
    expect([...used].sort()).toEqual(SHARDS);
  });

  test("does not depend on the order shards are listed", () => {
    expect(assign([...SHARDS].reverse())).toEqual(assign(SHARDS));
    expect(assign(["shard-1", "shard-2", "shard-0"])).toEqual(assign(SHARDS));
  });

  test("adding a shard moves only a minority of keys, all onto the new shard", () => {
    const before = assign(SHARDS);
    const after = assign([...SHARDS, "shard-3"]);
    const moved = KEYS.filter((_, i) => before[i] !== after[i]);
    expect(moved.length).toBeLessThan(KEYS.length / 2);
    expect(after.filter((name, i) => name !== before[i]).every((name) => name === "shard-3")).toBe(true);
  });

  test("maps fixed keys to fixed shards (pins SHA-256 first 8 bytes, 128 points)", () => {
    const strategy = new HashRingShardStrategy(SHARDS);
    const actual = Object.fromEntries(PINNED_KEYS.map((key) => [key, strategy.shardFor(key)]));
    expect(actual).toEqual(PINNED);
  });

  test("throws when constructed without shards", () => {
    expect(() => new HashRingShardStrategy([])).toThrow();
  });
});

