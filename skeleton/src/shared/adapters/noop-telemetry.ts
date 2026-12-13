import type { Telemetry } from "@/core/ports/telemetry";

/** Default telemetry: records nothing, costs nothing. */
export class NoopTelemetry implements Telemetry {
  increment(): void {}

  observe(): void {}

  trace<T>(_name: string, _attributes: unknown, work: () => Promise<T>): Promise<T> {
    return work();
  }

  currentTraceId(): undefined {
    return undefined;
  }

  async shutdown(): Promise<void> {}
}
