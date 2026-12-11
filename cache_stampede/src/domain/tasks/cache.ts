import { RedisService } from "@/lib/redis";
import { Task } from "./entity";

const CACHE_TTL_SECONDS = 10;
const LOCK_TTL_SECONDS = 10;
const LOCK_WAIT_MARGIN_MS = 500;
const POLL_INTERVAL_MS = 50;
const MAX_JITTER_MS = 25;

export class TaskCache {
  constructor(private readonly redisService: RedisService) {}

  public async setTask(task: Task): Promise<void> {
    await this.redisService.set(
      this.getTaskKey(task.id),
      JSON.stringify(task),
      CACHE_TTL_SECONDS,
    );
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Rebuild a missing cache entry with at most one database call at a time.
   *
   * The caller has already seen a cache miss. Everyone who misses at the same
   * moment races for a Redis lock: the winner reads the database and fills the
   * cache, the losers poll the cache until it is filled. If the winner dies,
   * the lock expires and one of the waiters takes over.
   */
  public async withNoStampede(
    id: string,
    dbCall: () => Promise<Task | undefined>,
    options?: { lockTtl?: number; pollMs?: number },
  ): Promise<Task | undefined> {
    const lockKey = this.getLockKey(id);
    const lockTtl = options?.lockTtl ?? LOCK_TTL_SECONDS;
    const pollMs = options?.pollMs ?? POLL_INTERVAL_MS;
    // Wait at least as long as a dead lock holder can block us.
    const deadline = Date.now() + lockTtl * 1000 + LOCK_WAIT_MARGIN_MS;

    while (Date.now() < deadline) {
      const token = await this.redisService.acquireLock(lockKey, lockTtl);

      if (token) {
        try {
          // Someone may have filled the cache between our miss and our lock.
          const alreadyFilled = await this.getTask(id);
          if (alreadyFilled) return alreadyFilled;

          const task = await dbCall();
          // Await the write: the lock must not be released before the cache is full.
          if (task) await this.setTask(task);
          return task;
        } finally {
          await this.redisService.releaseLock(lockKey, token);
        }
      }

      // Jitter keeps the waiters from polling in lockstep.
      await this.delay(pollMs + Math.random() * MAX_JITTER_MS);

      const filledByWinner = await this.getTask(id);
      if (filledByWinner) return filledByWinner;
    }

    throw new Error(`Timed out waiting for the cache to fill: ${lockKey}`);
  }

  public async getTask(id: string): Promise<Task | null> {
    const result = await this.redisService.get(this.getTaskKey(id));
    if (!result) return null;
    return JSON.parse(result) as Task;
  }

  public async delTask(id: string): Promise<void> {
    await this.redisService.del(this.getTaskKey(id));
  }

  private getTaskKey(id: string): string {
    return `task:${id}`;
  }

  private getLockKey(id: string): string {
    return `lock:task:${id}`;
  }
}
