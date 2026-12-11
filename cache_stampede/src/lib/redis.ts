import Redis, { type RedisOptions } from "ioredis";
import { ConfigSchema, ConfigService } from "./config";

/**
 * Thin Redis wrapper: cache reads/writes plus the lock used to
 * stop cache stampedes (SET NX EX to acquire, token-checked Lua to release).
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
}
