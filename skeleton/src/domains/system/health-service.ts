import type { HealthCheckable } from "@/core/ports/health-checkable";

export type CheckState = "up" | "down";

export interface HealthReport {
  readonly status: "ok" | "unhealthy";
  readonly message: string;
  readonly checks: Readonly<Record<string, CheckState>>;
}

export class HealthService {
  constructor(private readonly targets: Readonly<Record<string, HealthCheckable>>) {}

  async check(): Promise<HealthReport> {
    const entries = await Promise.all(
      Object.entries(this.targets).map(async ([name, target]) => {
        const state: CheckState = await target.ping().then(
          () => "up",
          () => "down",
        );
        return [name, state] as const;
      }),
    );
    const checks = Object.fromEntries(entries);
    const healthy = entries.every(([, state]) => state === "up");
    return {
      status: healthy ? "ok" : "unhealthy",
      message: healthy ? "Okay, this service is healthy." : "This service is unhealthy.",
      checks,
    };
  }
}
