import {
  context,
  SpanStatusCode,
  trace as traceApi,
  type Counter,
  type Histogram,
  type Meter,
  type Tracer,
} from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { MeterProvider, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { BasicTracerProvider, BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import type { MetricName } from "@/core/kernel/metrics";
import type { Telemetry, TelemetryAttributes } from "@/core/ports/telemetry";

const METRIC_EXPORT_INTERVAL_MS = 5_000;
const DURATION_SUFFIX = ".duration";
/** Seconds: from 1 ms (a cache hit) to 10 s (a stalled shard). */
const DURATION_BUCKETS_SECONDS = [
  0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10,
];

export interface OtelOptions {
  readonly serviceName: string;
  /** OTLP/HTTP base URL, e.g. http://localhost:4318 */
  readonly endpoint: string;
}

export class OtelTelemetry implements Telemetry {
  private readonly counters = new Map<MetricName, Counter>();
  private readonly histograms = new Map<MetricName, Histogram>();

  private constructor(
    private readonly tracer: Tracer,
    private readonly meter: Meter,
    private readonly tracerProvider: BasicTracerProvider,
    private readonly meterProvider: MeterProvider,
  ) {}

  static create(options: OtelOptions): OtelTelemetry {
    // Needed so spans started inside `trace()` see their parent across awaits.
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());

    const resource = resourceFromAttributes({ "service.name": options.serviceName });
    const base = options.endpoint.replace(/\/$/, "");

    const tracerProvider = new BasicTracerProvider({
      resource,
      spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter({ url: `${base}/v1/traces` }))],
    });
    const meterProvider = new MeterProvider({
      resource,
      readers: [
        new PeriodicExportingMetricReader({
          exporter: new OTLPMetricExporter({ url: `${base}/v1/metrics` }),
          exportIntervalMillis: METRIC_EXPORT_INTERVAL_MS,
        }),
      ],
    });
    return new OtelTelemetry(
      tracerProvider.getTracer(options.serviceName),
      meterProvider.getMeter(options.serviceName),
      tracerProvider,
      meterProvider,
    );
  }

  increment(name: MetricName, attributes?: TelemetryAttributes, value = 1): void {
    this.counter(name).add(value, attributes);
  }

  observe(name: MetricName, value: number, attributes?: TelemetryAttributes): void {
    this.histogram(name).record(value, attributes);
  }

  trace<T>(name: string, attributes: TelemetryAttributes, work: () => Promise<T>): Promise<T> {
    return this.tracer.startActiveSpan(name, { attributes }, async (span) => {
      try {
        return await work();
      } catch (error) {
        span.recordException(error instanceof Error ? error : String(error));
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    });
  }

  currentTraceId(): string | undefined {
    return traceApi.getSpan(context.active())?.spanContext().traceId;
  }

  async shutdown(): Promise<void> {
    await Promise.all([this.tracerProvider.shutdown(), this.meterProvider.shutdown()]);
  }

  private counter(name: MetricName): Counter {
    const existing = this.counters.get(name);
    if (existing) return existing;
    const created = this.meter.createCounter(name);
    this.counters.set(name, created);
    return created;
  }

  private histogram(name: MetricName): Histogram {
    const existing = this.histograms.get(name);
    if (existing) return existing;
    const isDuration = name.endsWith(DURATION_SUFFIX);
    const created = this.meter.createHistogram(name, {
      ...(isDuration && {
        unit: "s",
        advice: { explicitBucketBoundaries: DURATION_BUCKETS_SECONDS },
      }),
    });
    this.histograms.set(name, created);
    return created;
  }
}
