import { Elysia, type AnyElysia } from "elysia";
import type { RouteProvider } from "@/core/contracts/route-provider";
import type { UserParser } from "./parser";
import type { UserService } from "./service";

const HTTP_CREATED = 201;

export class UserHandler implements RouteProvider {
  constructor(
    private readonly parser: UserParser,
    private readonly service: UserService,
  ) {}

  routes(): AnyElysia {
    const routes = new Elysia({ prefix: "/users" });

    routes.post("/", async ({ body, set }) => {
      const user = await this.service.create(this.parser.parseCreate(body));
      set.status = HTTP_CREATED;
      return user.toJSON();
    });

    routes.get("/", async () => {
      const users = await this.service.list();
      return users.map((user) => user.toJSON());
    });

    routes.get("/:id", async ({ params }) => {
      const user = await this.service.getById(this.parser.parseId(params.id));
      return user.toJSON();
    });

    return routes;
  }
}
