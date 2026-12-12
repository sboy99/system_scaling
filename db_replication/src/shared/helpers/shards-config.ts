import { z } from "zod";
import type { NodeRole } from "@/core/contracts/database-manager";

const NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ROLES: ReadonlySet<string> = new Set(["primary", "replica"]);
const NAME_RULE = "lowercase letters, digits and hyphens";

export const DEFAULT_SHARDS = JSON.stringify([
  {
    name: "default",
    nodes: [{ name: "default-db", url: "sqlite://:memory:", role: "primary" }],
  },
]);

const nameSchema = (kind: "shard" | "node") =>
  z.string().regex(NAME_PATTERN, {
    error: (issue) =>
      `invalid ${kind} name "${String(issue.input)}": names may only use ${NAME_RULE}`,
  });

interface NodeConfig {
  readonly name: string;
  readonly url: string;
  readonly role: NodeRole;
}

/** Names that appear more than once, each reported once, in order of first repeat. */
function duplicatesOf(names: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) repeated.add(name);
    seen.add(name);
  }
  return [...repeated];
}

const isRole = (value: unknown): value is NodeRole => typeof value === "string" && ROLES.has(value);

/** Validates one raw node; every message names the shard and node it is about. */
function nodeProblems(shardName: string, raw: unknown, index: number): readonly string[] {
  const entry = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const label = typeof entry.name === "string" ? `node "${entry.name}"` : `node #${index}`;
  const where = `${label} in shard "${shardName}"`;
  const problems: string[] = [];
  const nameResult = nameSchema("node").safeParse(entry.name);
  if (!nameResult.success) {
    problems.push(`${where}: ${nameResult.error.issues.map((issue) => issue.message).join("; ")}`);
  }
  if (typeof entry.url !== "string" || entry.url.length === 0) {
    problems.push(`${where} needs a non-empty url`);
  }
  if (!isRole(entry.role)) {
    problems.push(`${where} has invalid role ${JSON.stringify(entry.role) ?? "undefined"}: use "primary" or "replica"`);
  }
  return problems;
}

const ShardConfigSchema = z
  .object({
    name: nameSchema("shard"),
    nodes: z.array(z.unknown()),
  })
  .transform((shard, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (shard.nodes.length === 0) {
      fail(`shard "${shard.name}" must have at least one node`);
      return z.NEVER;
    }
    const problems = shard.nodes.flatMap((raw, index) => nodeProblems(shard.name, raw, index));
    if (problems.length > 0) {
      problems.forEach(fail);
      return z.NEVER;
    }
    // nodeProblems found nothing, so every raw node has the NodeConfig shape.
    const nodes = shard.nodes as readonly NodeConfig[];
    duplicatesOf(nodes.map((node) => node.name)).forEach((name) =>
      fail(`duplicate node name "${name}" in shard "${shard.name}"`),
    );
    const primaries = nodes.filter((node) => node.role === "primary");
    if (primaries.length !== 1) {
      fail(`shard "${shard.name}" must have exactly one primary, found ${primaries.length}`);
    }
    return {
      name: shard.name,
      nodes: nodes.map((node) => ({ name: node.name, url: node.url, role: node.role })),
    };
  });

const ShardListSchema = z
  .array(ShardConfigSchema)
  .min(1, "SHARDS must define at least one shard")
  .superRefine((shards, ctx) => {
    duplicatesOf(shards.map((shard) => shard.name)).forEach((name) =>
      ctx.addIssue({ code: "custom", message: `duplicate shard name "${name}"` }),
    );
  });

export const ShardsSchema = z
  .string()
  .default(DEFAULT_SHARDS)
  .transform((raw, ctx) => {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "SHARDS must be valid JSON" });
      return z.NEVER;
    }
  })
  .pipe(ShardListSchema);

export type ShardsConfig = z.infer<typeof ShardListSchema>;
