import "dotenv/config";
import { z } from "zod";
import fs from "fs";

const VERSION = JSON.parse(fs.readFileSync("./package.json", "utf-8")).version;

// Linear Zod schema - flat structure, no nested objects
export const ConfigSchema = z.object({
  // Redis config
  REDIS_HOST: z.string().default("localhost"),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),

  // Database config
  DATABASE_PATH: z.string().optional(),

  // Stampede lab config
  // "false" turns the lock off so the stampede can be reproduced (naive mode).
  STAMPEDE_PROTECTION: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  // Simulated per-query latency so one DB read is as slow as a real one.
  DB_LATENCY_MS: z.coerce.number().int().min(0).default(0),

  // Server config
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default("0.0.0.0"),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  // App config
  APP_NAME: z.string().default("cache-stampede"),
  APP_VERSION: z.string().default(VERSION),
});

export type Config = z.infer<typeof ConfigSchema>;

export class ConfigService {
  private _config: Config;

  constructor() {
    // Validate and set config
    this._config = this.validateConfig();
  }

  public get<T extends keyof Config>(key: T): Config[T] {
    return this._config[key];
  }

  private validateConfig(): Config {
    try {
      return ConfigSchema.parse(process.env);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new Error(
          `Configuration validation failed: ${(error as z.ZodError).message}`,
        );
      }
      throw error;
    }
  }
}
