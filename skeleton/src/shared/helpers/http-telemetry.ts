import type { Elysia } from "elysia";
import { Metrics } from "@/core/kernel/metrics";
import type { Telemetry } from "@/core/ports/telemetry";

const MS_PER_SECOND = 1000;
const HTTP_OK = 200;

/** Adds a request span (parent of every db/cache span) and request duration metrics to an app. */
export class HttpTelemetry {
  private readonly startedAt = new WeakMap<Request, number>();

  constructor(private readonly telemetry: Telemetry) {}

  apply(app: Elysia): void {
    // Elysia marks `wrap` internal and its types don't fit a request-scoped wrapper, hence the cast.
    // tests/telemetry.test.ts ("nests cache and db spans...") fails if an Elysia upgrade breaks it.
    // `wrap` runs the whole request inside our span so child spans nest under it.
    app.wrap(((handle: (request: Request) => unknown, request: Request) => {
      this.startedAt.set(request, performance.now());
      const { pathname } = new URL(request.url);
      return (incoming: Request) =>
        this.telemetry.trace(
          `HTTP ${request.method}`,
          { "http.request.method": request.method, "url.path": pathname },
          async () => handle(incoming),
        );
    }) as never);

    app.onAfterResponse({ as: "global" }, ({ request, route, set }) => {
      const start = this.startedAt.get(request);
      if (start === undefined) return;
      this.startedAt.delete(request);
      this.telemetry.observe(Metrics.httpRequestDuration, (performance.now() - start) / MS_PER_SECOND, {
        method: request.method,
        route,
        status: Number(set.status ?? HTTP_OK),
      });
    });
  }
}
