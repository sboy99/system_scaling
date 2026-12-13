import { Metrics } from "@/core/kernel/metrics";
import type { Cache } from "@/core/ports/cache";
import type { Telemetry } from "@/core/ports/telemetry";
import { Instrumenter } from "@/shared/helpers/instrumenter";

/** Decorates any Cache with spans, latency, and hit/miss counts. */
export class InstrumentedCache implements Cache {
  private readonly instrumenter: Instrumenter;

  constructor(
    private readonly inner: Cache,
    private readonly telemetry: Telemetry,
  ) {
    this.instrumenter = new Instrumenter(telemetry);
  }

  async get(key: string): Promise<string | null> {
    const value = await this.run("get", () => this.inner.get(key));
    this.telemetry.increment(Metrics.cacheLookups, { result: value === null ? "miss" : "hit" });
    return value;
  }

  set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    return this.run("set", () => this.inner.set(key, value, ttlSeconds));
  }

  del(key: string): Promise<void> {
    return this.run("del", () => this.inner.del(key));
  }

  ping(): Promise<void> {
    return this.inner.ping();
  }

  close(): Promise<void> {
    return this.inner.close();
  }

  private run<T>(operation: string, work: () => Promise<T>): Promise<T> {
    return this.instrumenter.measure(`cache.${operation}`, Metrics.cacheOperationDuration, { operation }, work);
  }
}
