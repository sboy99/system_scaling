import Redis, { type RedisOptions } from "ioredis";
import { ConfigSchema, ConfigService } from "./config";

/**
 * Cache stampede protection service.
 * Uses Redis as the backing store for a ready/notify pattern
 * to prevent thundering herd problems.
 */
export class RedisService {
  private redis: Redis;

  constructor(private configService: ConfigService) {
    this.redis = this.createRedisClient();
  }

  private createRedisClient(): Redis {
    const redisHost = this.configService.get("REDIS_HOST");
    const redisPort = this.configService.get("REDIS_PORT");

    const connectionOptions: RedisOptions = {
      host: redisHost,
      port: redisPort,
    };

    return new Redis(connectionOptions);
  }

  /**
   * Get a value from the cache.
   */
  async get(key: string): Promise<string | null> {
    return this.redis.get(key);
  }

  /**
   * Set a value in the cache with optional TTL.
   */
  async set(key: string, value: string, ttl?: number): Promise<boolean> {
    if (ttl) {
      await this.redis.set(key, value, "EX", ttl);
    } else {
      await this.redis.set(key, value);
    }
    return true;
  }

  /**
   * Set a lock on a key with TTL.
   * Used to prevent concurrent processing of the same resource.
   */
  public async acquireLock(
    lockKey: string,
    ttl: number,
  ): Promise<string | null> {
    const token = crypto.randomUUID();
    const result = await this.redis.set(lockKey, token, "EX", ttl, "NX");
    return result === "OK" ? token : null;
  }

  public async releaseLock(lockKey: string, token: string): Promise<boolean> {
    const script = `
       if redis.call("GET", KEYS[1]) == ARGV[1] then
         return redis.call("DEL", KEYS[1])
       end

       return 0
     `;
    const result = await this.redis.eval(script, 1, lockKey, token);
    return result === 1;
  }

  /**
   * Delete a key from the cache.
   */
  async del(key: string): Promise<boolean> {
    const result = await this.redis.del(key);
    return result > 0;
  }

  /**
   * Check if a key is currently being rebuilt (cache stampede protection).
   * Used to allow only one request to regenerate the cache.
   */
  async isReady(key: string): Promise<boolean> {
    const result = await this.redis.get(key);
    return result === null;
  }

  /**
   * Mark a key as "not ready" (being rebuilt by another request).
   * Sets a flag with an optional TTL to prevent indefinite blocking.
   */
  async setUnready(key: string, ttl?: number): Promise<void> {
    const unreadyKey = `unready:${key}`;
    if (ttl) {
      await this.redis.set(unreadyKey, "1", "EX", ttl);
    } else {
      await this.redis.set(unreadyKey, "1");
    }
  }

  /**
   * Clear the "unready" flag after cache rebuild completes.
   */
  async setReady(key: string): Promise<void> {
    const unreadyKey = `unready:${key}`;
    await this.redis.del(unreadyKey);
  }
}
