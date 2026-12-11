/** Anything that can report whether its connection is alive. Rejects when unhealthy. */
export interface HealthCheckable {
  ping(): Promise<void>;
}
