import type { Logger } from "@/core/ports/logger";

export class ConsoleLogger implements Logger {
  info(message: string, context?: Record<string, unknown>): void {
    console.log(this.format("INFO", message, context));
  }

  error(message: string, context?: Record<string, unknown>): void {
    console.error(this.format("ERROR", message, context));
  }

  private format(level: string, message: string, context?: Record<string, unknown>): string {
    const suffix = context ? ` ${JSON.stringify(context)}` : "";
    return `[${level}] ${message}${suffix}`;
  }
}
