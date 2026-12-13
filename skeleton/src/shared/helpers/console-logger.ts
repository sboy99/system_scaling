import type { Logger } from "@/core/ports/logger";

export class ConsoleLogger implements Logger {
  /** `traceId` returns the active trace id so a log line can be matched to its trace. */
  constructor(private readonly traceId: () => string | undefined = () => undefined) {}

  info(message: string, context?: Record<string, unknown>): void {
    console.log(this.format("INFO", message, context));
  }

  error(message: string, context?: Record<string, unknown>): void {
    console.error(this.format("ERROR", message, context));
  }

  private format(level: string, message: string, context?: Record<string, unknown>): string {
    const traceId = this.traceId();
    const fields = traceId ? { ...context, traceId } : context;
    const suffix = fields ? ` ${JSON.stringify(fields)}` : "";
    return `[${level}] ${message}${suffix}`;
  }
}
