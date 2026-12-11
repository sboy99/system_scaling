import { Elysia, type AnyElysia } from "elysia";
import type { RouteProvider } from "@/core/contracts/route-provider";
import type { ProjectInfo } from "@/shared/helpers/project-info";
import type { HealthService } from "./health-service";

const HTTP_UNAVAILABLE = 503;

export class SystemHandler implements RouteProvider {
  constructor(
    private readonly projectInfo: ProjectInfo,
    private readonly healthService: HealthService,
  ) {}

  routes(): AnyElysia {
    const routes = new Elysia();

    routes.get("/", () => this.projectInfo.toJSON());

    routes.get("/health", async ({ set }) => {
      const report = await this.healthService.check();
      if (report.status !== "ok") set.status = HTTP_UNAVAILABLE;
      return report;
    });

    return routes;
  }
}
