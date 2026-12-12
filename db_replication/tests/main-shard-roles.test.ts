import { describe, expect, spyOn, test } from "bun:test";
import { Main } from "@/main";

const shardsWith = (roleA: string, roleB: string) =>
  JSON.stringify([
    {
      name: "s",
      nodes: [
        { name: "db-a", url: "sqlite://:memory:", role: roleA },
        { name: "db-b", url: "sqlite://:memory:", role: roleB },
      ],
    },
  ]);

const writeTarget = async (shards: string): Promise<string> => {
  const logs: string[] = [];
  const spy = spyOn(console, "log").mockImplementation((line: string) => {
    logs.push(line);
  });
  const main = new Main({ SHARDS: shards });
  await main.initialize();
  logs.length = 0;
  await main.app.handle(
    new Request("http://localhost/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "role@example.com", name: "Role" }),
    }),
  );
  await main.shutdown();
  spy.mockRestore();
  return logs.join("\n");
};

describe("Main shard roles", () => {
  test("changing a node's role in SHARDS changes which node receives writes, with no renames", async () => {
    expect(await writeTarget(shardsWith("primary", "replica"))).toContain("Routed write to s/db-a");
    expect(await writeTarget(shardsWith("replica", "primary"))).toContain("Routed write to s/db-b");
  });
});
