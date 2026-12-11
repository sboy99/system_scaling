import { RedisService } from "@/lib/redis";
import { Task } from "./entity";

export class TaskCache {
  constructor(private readonly redisService: RedisService) {}

  public async setTask(task: Task): Promise<void> {
    await this.redisService.set(
      this.getTaskKey(task.id),
      JSON.stringify(task),
      10,
    );
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  public async withNoStampede(
    id: string,
    dbCall: () => Promise<Task | undefined>,
    options?: { ttl?: number; retryDelay?: number; maxRetries?: number },
  ): Promise<Task | undefined> {
    const key = this.getLockKey(id);
    const ttl = options?.ttl ?? 10;
    const retryDelay = options?.retryDelay ?? 50;
    const maxRetries = options?.maxRetries ?? 10;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const token = await this.redisService.acquireLock(key, ttl);
      if (token) {
        try {
          const cTask = await this.getTask(id);
          if (cTask) return cTask;
          const dTask = await dbCall();
          if (dTask) await this.setTask(dTask);
          return dTask;
        } catch (e) {
        } finally {
          await this.redisService.releaseLock(key, token);
        }
      }
      if (attempt < maxRetries - 1) {
        await this.delay(retryDelay);
      }
    }
    // Scary handle later
    throw new Error(
      `Could not acquire lock for key: ${key} after ${maxRetries} retries`,
    );
  }

  public async getTask(id: string): Promise<Task | null> {
    const result = await this.redisService.get(this.getTaskKey(id));
    if (!result) {
      console.log(`MISS: ${id}`);
      return null;
    }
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

  private async withRetry<T>(
    retryCount: number,
    retryDelay: number,
    fn: () => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < retryCount; attempt++) {
      try {
        return await fn();
      } catch (error) {
        if (attempt >= retryCount - 1) {
          throw error;
        }
        if (retryDelay) await this.delay(retryDelay);
      }
    }
    throw new Error("Retry count exceeded");
  }
}
