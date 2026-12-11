/**
 * Reproduces a cache stampede: one hot key expires, N requests arrive at once.
 *
 *   bun run dev:naive     # terminal 1  (lock off)
 *   bun run bench         # terminal 2
 *
 *   bun run dev:protected # terminal 1  (lock on)
 *   bun run bench         # terminal 2
 */
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4000";
// Bun's fetch keeps at most 256 requests in flight, so more than that
// would just queue on the client and hide the real stampede size.
const DEFAULT_REQUESTS = 200;

type Stats = { dbReads: number; stampedeProtection: boolean };
type Task = { id: string };

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, init);
  if (!response.ok) throw new Error(`${path} -> ${response.status}`);
  return (await response.json()) as T;
}

async function ensureTaskId(): Promise<string> {
  await json("/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "benchmark task" }),
  });
  const tasks = await json<Task[]>("/tasks");
  const last = tasks.at(-1);
  if (!last) throw new Error("No task available to benchmark");
  return last.id;
}

function percentile(sortedMs: number[], p: number): number {
  const index = Math.min(sortedMs.length - 1, Math.ceil(p * sortedMs.length) - 1);
  return sortedMs[index] ?? 0;
}

async function timedGet(id: string): Promise<{ ok: boolean; ms: number }> {
  const start = performance.now();
  try {
    const response = await fetch(`${BASE_URL}/tasks/${id}`);
    await response.arrayBuffer();
    return { ok: response.ok, ms: performance.now() - start };
  } catch {
    return { ok: false, ms: performance.now() - start };
  }
}

async function main(): Promise<void> {
  const requests = Number(process.argv[2] ?? DEFAULT_REQUESTS);
  const id = await ensureTaskId();

  // Cold start: empty the cache entry and zero the DB read counter.
  await json(`/lab/reset/${id}`, { method: "POST" });

  const started = performance.now();
  const results = await Promise.all(
    Array.from({ length: requests }, () => timedGet(id)),
  );
  const totalMs = performance.now() - started;

  const { dbReads, stampedeProtection } = await json<Stats>("/lab/stats");
  const latencies = results.map((r) => r.ms).sort((a, b) => a - b);
  const failures = results.filter((r) => !r.ok).length;

  console.table({
    mode: stampedeProtection ? "protected (lock)" : "naive (no lock)",
    requests,
    "db reads": dbReads,
    failures,
    "total ms": Math.round(totalMs),
    "p50 ms": Math.round(percentile(latencies, 0.5)),
    "p95 ms": Math.round(percentile(latencies, 0.95)),
    "p99 ms": Math.round(percentile(latencies, 0.99)),
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
