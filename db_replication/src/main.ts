import { Elysia } from "elysia";
import type { RouteProvider } from "@/core/contracts/route-provider";
import pkg from "../package.json";
import type { Cache } from "@/core/ports/cache";
import type { DatabaseManager, Shard } from "@/core/contracts/database-manager";
import { HashShardStrategy } from "@/managers/hash-shard-strategy";
import { ShardedDatabaseManager } from "@/managers/sharded-database-manager";
import { MemoryCache } from "@/shared/adapters/memory-cache";
import { RedisCache } from "@/shared/adapters/redis-cache";
import { SqlClientFactory } from "@/shared/adapters/sql-client-factory";
import { createDatabaseManager } from "@/managers/create-database-manager";
import { FileMigrationReader } from "@/shared/db/file-migration-reader";
import { SqlMigrationStore } from "@/shared/db/sql-migration-store";
import { DbMigrator } from "@/shared/db/migrator";
import { CommitResolver } from "@/shared/helpers/commit-resolver";
import { ConfigService } from "@/shared/helpers/config-service";
import { ConsoleLogger } from "@/shared/helpers/console-logger";
import { HttpErrorMapper } from "@/shared/helpers/http-error-mapper";
import { ProjectInfo } from "@/shared/helpers/project-info";
import { SystemClock } from "@/shared/helpers/system-clock";
import { UuidGenerator } from "@/shared/helpers/uuid-generator";
import { NamespacedUserCache } from "@/domains/user/cache";
import { UserHandler } from "@/domains/user/handler";
import { UserMapper } from "@/domains/user/mapper";
import { UserParser } from "@/domains/user/parser";
import { SqlUserRepository } from "@/domains/user/repository";
import { UserService } from "@/domains/user/service";
import { SystemHandler } from "@/domains/system/handler";
import { HealthService } from "@/domains/system/health-service";

/** Composition root: every dependency is built here and injected downward. */
export class Main {
  readonly app: Elysia;
  private readonly config: ConfigService;
  private readonly logger = new ConsoleLogger();
  private readonly clock = new SystemClock();
  private readonly databaseManager: DatabaseManager;
  private readonly cache: Cache;
  private readonly migrator: DbMigrator;
  private readonly userRepository: SqlUserRepository;
  private readonly projectInfo: ProjectInfo;

  constructor(env: Record<string, string | undefined> = Bun.env) {
    this.config = new ConfigService(env);
    this.databaseManager = createDatabaseManager(this.config);
    this.migrator = new DbMigrator(
      this.databaseManager,
      new FileMigrationReader(),
      new SqlMigrationStore(),
    );
    this.cache = this.buildCache();
    this.projectInfo = new ProjectInfo(
      pkg,
      new CommitResolver(this.config.get("GIT_COMMIT")).resolve(),
    );

    const userMapper = new UserMapper();
    this.userRepository = new SqlUserRepository(this.databaseManager, userMapper);
    const userCache = new NamespacedUserCache(
      this.cache,
      userMapper,
      this.config.get("CACHE_TTL_SECONDS"),
      this.logger,
    );
    const userService = new UserService(
      this.userRepository,
      userCache,
      new UuidGenerator(),
      this.clock,
    );
    const userHandler = new UserHandler(new UserParser(), userService);
    const systemHandler = new SystemHandler(
      this.projectInfo,
      new HealthService({ database: this.databaseManager, cache: this.cache }),
    );

    this.app = this.buildApp([systemHandler, userHandler]);
  }

  async boot(): Promise<void> {
    await this.initialize();
    this.app.listen({
      hostname: this.config.get("HOST"),
      port: this.config.get("PORT"),
    });
    this.logger.info("Server started", {
      ...this.projectInfo.toJSON(),
      port: this.app.server?.port,
    });
  }

  async shutdown(): Promise<void> {
    if (this.app.server) await this.app.stop();
    await this.cache.close();
    await this.databaseManager.close();
  }

  /** Prepares storage without opening a port (used by tests). */
  async initialize(): Promise<void> {
    await this.migrator.migrate();
    await this.userRepository.initialize();
  }

  private buildApp(handlers: readonly RouteProvider[]): Elysia {
    const errorMapper = new HttpErrorMapper(this.logger);
    const app = new Elysia();
    app.onError(({ error, code }) =>
      errorMapper.toResponse(error, String(code)),
    );
    handlers.forEach((handler) => app.use(handler.routes()));
    return app;
  }

  private buildCache(): Cache {
    const redisUrl = this.config.get("REDIS_URL");
    return redisUrl ? new RedisCache(redisUrl) : new MemoryCache(this.clock);
  }
}

if (import.meta.main) {
  new Main().boot().catch((error) => {
    console.error("Failed to start", error);
    process.exit(1);
  });
}
