import { z } from "zod";
import { ShardsSchema } from "./shards-config";

const MAX_PORT = 65535;

export const ConfigSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(MAX_PORT).default(3000),
  HOST: z.string().default("0.0.0.0"),
  SHARDS: ShardsSchema,
  REDIS_URL: z.string().min(1).optional(),
  CACHE_TTL_SECONDS: z.coerce.number().int().min(1).default(60),
  GIT_COMMIT: z.string().min(1).optional(),
});

export type Config = z.infer<typeof ConfigSchema>;

export class ConfigService {
  private readonly config: Config;

  constructor(env: Record<string, string | undefined>) {
    const result = ConfigSchema.safeParse(env);
    if (!result.success) {
      const details = result.error.issues
        .map((issue) => `${issue.path.join(".") || "config"}: ${issue.message}`)
        .join("; ");
      throw new Error(`Configuration validation failed: ${details}`);
    }
    this.config = result.data;
  }

  get<K extends keyof Config>(key: K): Config[K] {
    return this.config[key];
  }
}
