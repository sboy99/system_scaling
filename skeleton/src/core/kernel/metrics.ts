/**
 * The only metric names the application emits. Adapters and tests import these, so a typo is a
 * compile error instead of a silent new time series. A name ending in `.duration` is a histogram
 * of seconds; the dashboard in observability/ queries these names (dots become underscores).
 */
export const Metrics = {
  httpRequestDuration: "http.server.request.duration",
  dbOperationDuration: "db.client.operation.duration",
  dbFanoutSize: "db.fanout.size",
  cacheOperationDuration: "cache.operation.duration",
  cacheLookups: "cache.lookups",
} as const;

export type MetricName = (typeof Metrics)[keyof typeof Metrics];
