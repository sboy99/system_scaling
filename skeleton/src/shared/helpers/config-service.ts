import { z } from "zod";

const DEFAULT_SHARDS = '[{"primary":"sqlite://:memory:"}]';
const MAX_PORT = 65535;

const ShardConfigSchema = z.object({
  primary: z.string().min(1),
  replicas: z.array(z.string().min(1)).default([]),
});

const ShardsSchema = z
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
  .pipe(z.array(ShardConfigSchema).min(1));

const BooleanFlagSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

export const ConfigSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(MAX_PORT).default(3000),
  HOST: z.string().default("0.0.0.0"),
  SHARDS: ShardsSchema,
  REDIS_URL: z.string().min(1).optional(),
  CACHE_TTL_SECONDS: z.coerce.number().int().min(1).default(60),
  GIT_COMMIT: z.string().min(1).optional(),
  OTEL_ENABLED: BooleanFlagSchema,
  OTEL_SERVICE_NAME: z.string().min(1).default("skeleton"),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().default("http://localhost:4318"),
});

export type Config = z.infer<typeof ConfigSchema>;

export class ConfigService {
  private readonly config: Config;

  constructor(env: Record<string, string | undefined>) {
    const result = ConfigSchema.safeParse(env);
    if (!result.success) {
      throw new Error(`Configuration validation failed: ${result.error.message}`);
    }
    this.config = result.data;
  }

  get<K extends keyof Config>(key: K): Config[K] {
    return this.config[key];
  }
}
