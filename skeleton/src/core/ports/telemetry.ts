import type { MetricName } from "@/core/kernel/metrics";

export type TelemetryAttributes = Readonly<Record<string, string | number | boolean>>;

/**
 * Metrics and traces behind one small port. Metric names come from `Metrics`
 * (core/kernel/metrics.ts); a name ending in `.duration` is a histogram of seconds.
 */
export interface Telemetry {
  /** Adds `value` to a monotonic counter. */
  increment(name: MetricName, attributes?: TelemetryAttributes, value?: number): void;
  /** Records one observation (a duration in seconds, a size) in a histogram. */
  observe(name: MetricName, value: number, attributes?: TelemetryAttributes): void;
  /** Runs `work` inside a span; spans started inside it become its children. */
  trace<T>(name: string, attributes: TelemetryAttributes, work: () => Promise<T>): Promise<T>;
  /** Trace id of the active span, if any, so logs can be matched to traces. */
  currentTraceId(): string | undefined;
  /** Flushes buffered telemetry. */
  shutdown(): Promise<void>;
}
