import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Metrics } from "@/core/kernel/metrics";
import { Main } from "@/main";
import { ConsoleLogger } from "@/shared/helpers/console-logger";
import { RecordingTelemetry } from "./recording-telemetry";

const BASE = "http://localhost";

describe("telemetry wiring", () => {
  const telemetry = new RecordingTelemetry();
  const main = new Main({}, telemetry);

  beforeAll(async () => {
    await main.initialize();
  });
  afterAll(async () => {
    await main.shutdown();
  });

  const send = (path: string, init?: RequestInit) =>
    main.app.handle(new Request(`${BASE}${path}`, init));

  test("nests cache and db spans under the request span", async () => {
    // Arrange
    const created = await send("/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "trace@example.com", name: "Trace" }),
    });
    const { id } = (await created.json()) as { id: string };
    telemetry.spans.length = 0;

    // Act
    await send(`/users/${id}`);
    await send("/users");

    // Assert
    const names = telemetry.spans.map((span) => span.name);
    expect(names).toContain("HTTP GET");
    expect(names).toContain("cache.get");
    expect(names).toContain("db.query");
    const parentOf = (name: string) => telemetry.spans.find((span) => span.name === name)?.parent;
    expect(parentOf("cache.get")).toBe("HTTP GET");
    expect(parentOf("db.queryAll")).toBe("HTTP GET");
    expect(parentOf("db.query")).toBe("db.queryAll");
  });

  test("counts cache hits and misses", async () => {
    // Arrange
    const created = await send("/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "cache@example.com", name: "Cache" }),
    });
    const { id } = (await created.json()) as { id: string };
    telemetry.counts.length = 0;

    // Act
    await send(`/users/${id}`);
    await send(`/users/${id}`);

    // Assert
    const results = telemetry.counts.filter((m) => m.name === Metrics.cacheLookups).map((m) => m.attributes.result);
    expect(results).toContain("hit");
  });

  test("records request duration by route template, not raw path", async () => {
    // Arrange
    telemetry.observations.length = 0;

    // Act
    const recorded = telemetry.observed(Metrics.httpRequestDuration, (a) => a.route === "/health");
    await send("/users/00000000-0000-4000-8000-000000000000");
    await send("/health");
    await recorded;

    // Assert
    const routes = telemetry.observations
      .filter((m) => m.name === Metrics.httpRequestDuration)
      .map((m) => m.attributes.route);
    expect(routes).toContain("/users/:id");
    expect(routes).toContain("/health");
  });

  test("records the fan-out size when listing users", async () => {
    // Arrange
    telemetry.observations.length = 0;

    // Act
    await send("/users");

    // Assert
    const fanout = telemetry.observations.find((m) => m.name === Metrics.dbFanoutSize);
    expect(fanout?.value).toBe(1);
    expect(telemetry.spans.map((span) => span.name)).toContain("db.queryAll");
  });

  test("keeps SQL text off metric labels", async () => {
    // Arrange
    telemetry.observations.length = 0;

    // Act
    await send("/users");

    // Assert
    const dbMetrics = telemetry.observations.filter((m) => m.name === Metrics.dbOperationDuration);
    expect(dbMetrics.length).toBeGreaterThan(0);
    expect(dbMetrics.every((m) => !("db.query.text" in m.attributes))).toBe(true);
    expect(dbMetrics.every((m) => m.attributes.shard === "0" && m.attributes.role === "primary")).toBe(true);
  });
});

describe("ConsoleLogger trace correlation", () => {
  test("appends traceId when a trace is active", () => {
    // Arrange
    const lines: string[] = [];
    const original = console.log;
    console.log = (line: string) => lines.push(line);

    // Act
    new ConsoleLogger(() => "abc123").info("hello", { a: 1 });
    new ConsoleLogger().info("plain");
    console.log = original;

    // Assert
    expect(lines[0]).toBe('[INFO] hello {"a":1,"traceId":"abc123"}');
    expect(lines[1]).toBe("[INFO] plain");
  });
});
