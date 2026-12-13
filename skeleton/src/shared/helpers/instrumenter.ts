import type { MetricName } from "@/core/kernel/metrics";
import type { Telemetry, TelemetryAttributes } from "@/core/ports/telemetry";

const MS_PER_SECOND = 1000;

/**
 * Wraps an async operation in a span and records its duration with an `outcome` label.
 * `labels` go on both the span and the metric, so keep them low-cardinality;
 * `spanOnly` attributes (such as SQL text) go on the span alone.
 */
export class Instrumenter {
  constructor(private readonly telemetry: Telemetry) {}

  async measure<T>(
    spanName: string,
    durationMetric: MetricName,
    attributes: TelemetryAttributes,
    work: () => Promise<T>,
    spanOnly: TelemetryAttributes = {},
  ): Promise<T> {
    const startedAt = performance.now();
    let outcome = "ok";
    try {
      return await this.telemetry.trace(spanName, { ...attributes, ...spanOnly }, work);
    } catch (error) {
      outcome = "error";
      throw error;
    } finally {
      const seconds = (performance.now() - startedAt) / MS_PER_SECOND;
      this.telemetry.observe(durationMetric, seconds, { ...attributes, outcome });
    }
  }
}
