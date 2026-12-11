import type { HealthCheckable } from "./health-checkable";

export interface Cache extends HealthCheckable {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  close(): Promise<void>;
}
