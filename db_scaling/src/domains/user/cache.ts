import type { Cache } from "@/core/ports/cache";
import type { Logger } from "@/core/ports/logger";
import type { UserCache } from "./contracts";
import type { User } from "./entity";
import type { UserJson, UserMapper } from "./mapper";

const NAMESPACE = "user";

/** Cache failures are logged and treated as misses: the cache never takes the service down. */
export class NamespacedUserCache implements UserCache {
  constructor(
    private readonly cache: Cache,
    private readonly mapper: UserMapper,
    private readonly ttlSeconds: number,
    private readonly logger: Logger,
  ) {}

  async get(id: string): Promise<User | null> {
    try {
      const raw = await this.cache.get(this.key(id));
      return raw ? this.mapper.fromJson(JSON.parse(raw) as UserJson) : null;
    } catch (error) {
      this.logger.error("User cache get failed", { id, error: String(error) });
      return null;
    }
  }

  async set(user: User): Promise<void> {
    try {
      await this.cache.set(this.key(user.id), JSON.stringify(user), this.ttlSeconds);
    } catch (error) {
      this.logger.error("User cache set failed", { id: user.id, error: String(error) });
    }
  }

  async invalidate(id: string): Promise<void> {
    try {
      await this.cache.del(this.key(id));
    } catch (error) {
      this.logger.error("User cache invalidate failed", { id, error: String(error) });
    }
  }

  private key(id: string): string {
    return `${NAMESPACE}:${id}`;
  }
}
