import { Elysia } from "elysia";
import { ConfigService } from "./lib/config";
import { DatabaseService } from "./lib/db";
import { TaskRepository } from "./domain/tasks/repository";
import { TaskHandler } from "./domain/tasks/handler";
import { TaskParser } from "./domain/tasks/parser";
import { RedisService } from "./lib/redis";
import { TaskCache } from "./domain/tasks/cache";

class Main {
  private readonly app: Elysia;
  private readonly configService: ConfigService;
  private readonly taskHandler: TaskHandler;

  constructor() {
    const handlers = this.setupHandlers();
    this.taskHandler = handlers.taskHandler;
    this.configService = handlers.configService;
    this.app = new Elysia();
    this.registerRoutes(this.app);
  }

  private setupHandlers() {
    const configService = new ConfigService();
    const redisService = new RedisService(configService);
    const dbService = new DatabaseService(configService);
    const taskCache = new TaskCache(redisService);
    const taskRepository = new TaskRepository(
      dbService,
      configService.get("DB_LATENCY_MS"),
    );
    const taskParser = new TaskParser();
    const taskHandler = new TaskHandler(
      taskParser,
      taskCache,
      taskRepository,
      configService.get("STAMPEDE_PROTECTION"),
    );

    return { taskHandler, configService, dbService };
  }

  private registerRoutes(app: Elysia): void {
    app.get("/", () => "Hello Elysia");

    // CREATE - POST /tasks
    app.post("/tasks", async ({ body }) => {
      await this.taskHandler.handleCreate(body);
      return { status: "created" };
    });

    // READ ALL - GET /tasks
    app.get("/tasks", async () => {
      const tasks = await this.taskHandler.handleFindAll();
      return tasks.map((t) => ({
        id: t.id,
        name: t.name,
        status: t.status,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      }));
    });

    // READ ONE - GET /tasks/:id
    app.get("/tasks/:id", async ({ params: { id } }) => {
      const task = await this.taskHandler.handleFindById(id);
      if (!task) return new Response("Not Found", { status: 404 });
      return {
        id: task.id,
        name: task.name,
        status: task.status,
        createdAt: task.createdAt,
        updatedAt: task.updatedAt,
      };
    });

    // UPDATE - PUT /tasks/:id
    app.put("/tasks/:id", async ({ params: { id }, body }) => {
      const task = await this.taskHandler.handleUpdate(id, body);
      if (!task) return new Response("Not Found", { status: 404 });
      return {
        id: task.id,
        name: task.name,
        status: task.status,
        updatedAt: task.updatedAt,
      };
    });

    // LAB - how many DB reads happened, and a way to start a cold run
    app.get("/lab/stats", () => this.taskHandler.getStats());
    app.post("/lab/reset/:id", async ({ params: { id } }) => {
      await this.taskHandler.resetStats(id);
      return { status: "reset" };
    });

    // DELETE - DELETE /tasks/:id
    app.delete("/tasks/:id", async ({ params: { id } }) => {
      await this.taskHandler.handleDelete(id);
      return { status: "deleted" };
    });
  }

  public listen(): void {
    const hostname = this.configService.get("HOST");
    const port = this.configService.get("PORT");
    this.app.listen({ hostname, port });
    console.log(
      `🦊 Elysia is running at ${this.app.server?.hostname}:${this.app.server?.port}`,
    );
  }
}

new Main().listen();
