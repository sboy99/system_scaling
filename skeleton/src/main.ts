import { Elysia } from "elysia";
import type { RouteProvider } from "@/core/contracts/route-provider";
import pkg from "../package.json";
import type { Initializable } from "@/core/ports/initializable";
import type { Cache } from "@/core/ports/cache";
import type { SqlClient } from "@/core/ports/sql-client";
import type { Telemetry } from "@/core/ports/telemetry";
import type { DatabaseManager, Shard } from "@/core/contracts/database-manager";
import { HashShardStrategy } from "@/managers/hash-shard-strategy";
import { ShardedDatabaseManager } from "@/managers/sharded-database-manager";
import { InstrumentedCache } from "@/shared/adapters/instrumented-cache";
import { InstrumentedDatabaseManager } from "@/shared/adapters/instrumented-database-manager";
import { InstrumentedSqlClient, type DbLabels } from "@/shared/adapters/instrumented-sql-client";
import { MemoryCache } from "@/shared/adapters/memory-cache";
import { NoopTelemetry } from "@/shared/adapters/noop-telemetry";
import { OtelTelemetry } from "@/shared/adapters/otel-telemetry";
import { RedisCache } from "@/shared/adapters/redis-cache";
import { SqlClientFactory } from "@/shared/adapters/sql-client-factory";
import { CommitResolver } from "@/shared/helpers/commit-resolver";
import { ConfigService } from "@/shared/helpers/config-service";
import { ConsoleLogger } from "@/shared/helpers/console-logger";
import { HttpErrorMapper } from "@/shared/helpers/http-error-mapper";
import { HttpTelemetry } from "@/shared/helpers/http-telemetry";
import { Instrumenter } from "@/shared/helpers/instrumenter";
import { ProjectInfo } from "@/shared/helpers/project-info";
import { ShutdownSequence } from "@/shared/helpers/shutdown-sequence";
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
  private readonly telemetry: Telemetry;
  private readonly logger: ConsoleLogger;
  private readonly clock = new SystemClock();
  private readonly databases: DatabaseManager;
  private readonly cache: Cache;
  private readonly initializables: readonly Initializable[];
  private readonly projectInfo: ProjectInfo;

  /** `telemetry` overrides the env-driven choice (tests inject a recorder). */
  constructor(env: Record<string, string | undefined> = Bun.env, telemetry?: Telemetry) {
    this.config = new ConfigService(env);
    this.telemetry = telemetry ?? this.buildTelemetry();
    this.logger = new ConsoleLogger(() => this.telemetry.currentTraceId());
    this.databases = this.buildDatabaseManager();
    this.cache = this.buildCache();
    this.projectInfo = new ProjectInfo(
      pkg,
      new CommitResolver(this.config.get("GIT_COMMIT")).resolve(),
    );

    const userMapper = new UserMapper();
    const userRepository = new SqlUserRepository(this.databases, userMapper);
    this.initializables = [userRepository];
    const userCache = new NamespacedUserCache(
      this.cache,
      userMapper,
      this.config.get("CACHE_TTL_SECONDS"),
      this.logger,
    );
    const userService = new UserService(
      userRepository,
      userCache,
      new UuidGenerator(),
      this.clock,
    );
    const userHandler = new UserHandler(new UserParser(), userService);
    const systemHandler = new SystemHandler(
      this.projectInfo,
      new HealthService({ database: this.databases, cache: this.cache }),
    );

    this.app = this.buildApp([systemHandler, userHandler]);
  }

  async listen(): Promise<void> {
    await this.initialize();
    this.app.listen({ hostname: this.config.get("HOST"), port: this.config.get("PORT") });
    this.logger.info("Server started", {
      ...this.projectInfo.toJSON(),
      port: this.app.server?.port,
    });
  }

  /** Telemetry is flushed last, so it still records a failure while closing the others. */
  shutdown(): Promise<void> {
    return new ShutdownSequence([
      async () => {
        if (this.app.server) await this.app.stop();
      },
      () => this.cache.close(),
      () => this.databases.close(),
      () => this.telemetry.shutdown(),
    ]).run();
  }

  /** Prepares storage without opening a port (used by tests). */
  async initialize(): Promise<void> {
    await Promise.all(this.initializables.map((item) => item.initialize()));
  }

  private buildApp(handlers: readonly RouteProvider[]): Elysia {
    const errorMapper = new HttpErrorMapper(this.logger);
    const app = new Elysia();
    app.onError(({ error, code }) => errorMapper.toResponse(error, String(code)));
    new HttpTelemetry(this.telemetry).apply(app);
    handlers.forEach((handler) => app.use(handler.routes()));
    return app;
  }

  private buildDatabaseManager(): DatabaseManager {
    const factory = new SqlClientFactory();
    const instrumenter = new Instrumenter(this.telemetry);
    const connect = (url: string, shard: number, role: DbLabels["role"]): SqlClient =>
      new InstrumentedSqlClient(factory.create(url), { shard: String(shard), role }, instrumenter);

    const shards: Shard[] = this.config.get("SHARDS").map((shard, index) => ({
      primary: connect(shard.primary, index, "primary"),
      replicas: shard.replicas.map((url) => connect(url, index, "replica")),
    }));
    return new InstrumentedDatabaseManager(
      new ShardedDatabaseManager(shards, new HashShardStrategy()),
      this.telemetry,
    );
  }

  private buildCache(): Cache {
    const redisUrl = this.config.get("REDIS_URL");
    const cache = redisUrl ? new RedisCache(redisUrl) : new MemoryCache(this.clock);
    return new InstrumentedCache(cache, this.telemetry);
  }

  /** Opt-in: without OTEL_ENABLED=true every telemetry call is a no-op. */
  private buildTelemetry(): Telemetry {
    if (!this.config.get("OTEL_ENABLED")) return new NoopTelemetry();
    return OtelTelemetry.create({
      serviceName: this.config.get("OTEL_SERVICE_NAME"),
      endpoint: this.config.get("OTEL_EXPORTER_OTLP_ENDPOINT"),
    });
  }
}

if (import.meta.main) {
  new Main().listen().catch((error) => {
    console.error("Failed to start", error);
    process.exit(1);
  });
}
