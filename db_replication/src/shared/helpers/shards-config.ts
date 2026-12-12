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

const NodeConfigSchema = z.object({
  name: nameSchema("node"),
  url: z.string().min(1),
  role: z.string(),
});

const ShardConfigSchema = z
  .object({
    name: nameSchema("shard"),
    nodes: z.array(NodeConfigSchema).min(1),
  })
  .superRefine((shard, ctx) => {
    const seen = new Set<string>();
    for (const node of shard.nodes) {
      if (seen.has(node.name)) {
        ctx.addIssue({
          code: "custom",
          message: `duplicate node name "${node.name}" in shard "${shard.name}"`,
        });
      }
      seen.add(node.name);
    }
    const badRoles = shard.nodes.filter((node) => !ROLES.has(node.role));
    for (const node of badRoles) {
      ctx.addIssue({
        code: "custom",
        message: `node "${node.name}" in shard "${shard.name}" has invalid role "${node.role}": use "primary" or "replica"`,
      });
    }
    if (badRoles.length > 0) return;
    const primaries = shard.nodes.filter((node) => node.role === "primary");
    if (primaries.length !== 1) {
      ctx.addIssue({
        code: "custom",
        message: `shard "${shard.name}" must have exactly one primary, found ${primaries.length}`,
      });
    }
  })
  // Roles were checked above, so narrowing the string to NodeRole is safe.
  .transform((shard) => ({
    ...shard,
    nodes: shard.nodes.map((node) => ({ ...node, role: node.role as NodeRole })),
  }));

const ShardListSchema = z
  .array(ShardConfigSchema)
  .min(1, "SHARDS must define at least one shard")
  .superRefine((shards, ctx) => {
    const seen = new Set<string>();
    for (const shard of shards) {
      if (seen.has(shard.name)) {
        ctx.addIssue({ code: "custom", message: `duplicate shard name "${shard.name}"` });
      }
      seen.add(shard.name);
    }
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
