import { describe, expect, test } from "bun:test";
import { ConfigService } from "@/shared/helpers/config-service";

const node = (name: string, role: string, url = "sqlite://:memory:") => ({ name, url, role });
const load = (shards: unknown) => new ConfigService({ SHARDS: JSON.stringify(shards) });

describe("SHARDS config", () => {
  test("defaults to one shard with one primary node on in-memory SQLite", () => {
    const shards = new ConfigService({}).get("SHARDS");
    expect(shards).toEqual([
      { name: "default", nodes: [{ name: "default-db", url: "sqlite://:memory:", role: "primary" }] },
    ]);
  });

  test("accepts named shards with a primary and replicas", () => {
    const shards = load([{ name: "shard-0", nodes: [node("db-a", "primary"), node("replica-1", "replica")] }]).get("SHARDS");
    expect(shards[0]?.nodes.map((n) => n.name)).toEqual(["db-a", "replica-1"]);
  });

  test("rejects the old primary/replicas shape", () => {
    expect(() => load([{ primary: "sqlite://:memory:", replicas: [] }])).toThrow("Configuration validation failed");
  });

  test("rejects an empty SHARDS list", () => {
    expect(() => load([])).toThrow("at least one shard");
  });

  test("rejects a shard name with uppercase letters, naming the entry", () => {
    expect(() => load([{ name: "Shard_0", nodes: [node("db-a", "primary")] }])).toThrow("Shard_0");
  });

  test("rejects a node name that is not lowercase letters, digits and hyphens", () => {
    expect(() => load([{ name: "s", nodes: [node("db_a", "primary")] }])).toThrow("db_a");
    expect(() => load([{ name: "s", nodes: [node("-db", "primary")] }])).toThrow("-db");
  });

  test("rejects duplicate shard names", () => {
    const shard = { name: "s", nodes: [node("a", "primary")] };
    expect(() => load([shard, shard])).toThrow('duplicate shard name "s"');
  });

  test("rejects duplicate node names within a shard but allows them across shards", () => {
    expect(() => load([{ name: "s", nodes: [node("a", "primary"), node("a", "replica")] }])).toThrow(
      'duplicate node name "a" in shard "s"',
    );
    expect(() =>
      load([
        { name: "s1", nodes: [node("a", "primary")] },
        { name: "s2", nodes: [node("a", "primary")] },
      ]),
    ).not.toThrow();
  });

  test("rejects a role other than primary or replica", () => {
    expect(() => load([{ name: "s", nodes: [node("a", "leader")] }])).toThrow("a");
  });

  test("rejects a shard without exactly one primary", () => {
    expect(() => load([{ name: "s", nodes: [node("a", "replica")] }])).toThrow('shard "s" must have exactly one primary');
    expect(() => load([{ name: "s", nodes: [node("a", "primary"), node("b", "primary")] }])).toThrow(
      'shard "s" must have exactly one primary',
    );
  });

  test("a bad node name names the shard it belongs to", () => {
    expect(() => load([{ name: "s-one", nodes: [node("db_a", "primary")] }])).toThrow('shard "s-one"');
  });

  test("a missing or non-string role names the shard and node", () => {
    const missing = { name: "db-a", url: "sqlite://:memory:" };
    expect(() => load([{ name: "s-one", nodes: [missing] }])).toThrow('node "db-a" in shard "s-one"');
    expect(() => load([{ name: "s-one", nodes: [{ ...missing, role: 5 }] }])).toThrow('node "db-a" in shard "s-one"');
  });

  test("a missing or empty url names the shard and node", () => {
    expect(() => load([{ name: "s-one", nodes: [{ name: "db-a", role: "primary" }] }])).toThrow(
      'node "db-a" in shard "s-one"',
    );
    expect(() => load([{ name: "s-one", nodes: [node("db-a", "primary", "")] }])).toThrow(
      'node "db-a" in shard "s-one"',
    );
  });

  test("a shard with no nodes names the shard", () => {
    expect(() => load([{ name: "s-one", nodes: [] }])).toThrow('shard "s-one" must have at least one node');
  });
});
