import { AsyncLocalStorage } from "node:async_hooks";
import type { MetricName } from "@/core/kernel/metrics";
import type { Telemetry, TelemetryAttributes } from "@/core/ports/telemetry";

export interface RecordedSpan {
  readonly name: string;
  readonly attributes: TelemetryAttributes;
  readonly parent: string | undefined;
}

export interface RecordedMetric {
  readonly name: MetricName;
  readonly value: number;
  readonly attributes: TelemetryAttributes;
}

/** Test double: remembers spans (with their parent) and metrics. */
export class RecordingTelemetry implements Telemetry {
  readonly spans: RecordedSpan[] = [];
  readonly counts: RecordedMetric[] = [];
  readonly observations: RecordedMetric[] = [];
  private readonly waiters: ((metric: RecordedMetric) => void)[] = [];
  private readonly active = new AsyncLocalStorage<string>();

  increment(name: MetricName, attributes: TelemetryAttributes = {}, value = 1): void {
    this.counts.push({ name, value, attributes });
  }

  observe(name: MetricName, value: number, attributes: TelemetryAttributes = {}): void {
    this.observations.push({ name, value, attributes });
    this.waiters.forEach((waiter) => waiter({ name, value, attributes }));
  }

  /**
   * Resolves when an observation of `name` whose attributes satisfy `matches` is recorded (some,
   * like request duration, are recorded after the response returns). Call it before the action.
   */
  observed(name: MetricName, matches: (attributes: TelemetryAttributes) => boolean): Promise<void> {
    return new Promise((resolve) => {
      this.waiters.push((metric) => {
        if (metric.name === name && matches(metric.attributes)) resolve();
      });
    });
  }

  trace<T>(name: string, attributes: TelemetryAttributes, work: () => Promise<T>): Promise<T> {
    this.spans.push({ name, attributes, parent: this.active.getStore() });
    return this.active.run(name, work);
  }

  currentTraceId(): string | undefined {
    return this.active.getStore() ? "trace-1" : undefined;
  }

  async shutdown(): Promise<void> {}
}
