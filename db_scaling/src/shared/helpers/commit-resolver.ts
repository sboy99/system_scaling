const UNKNOWN_COMMIT = "unknown";

/** Resolves the running commit: GIT_COMMIT env, then `git rev-parse`, then "unknown". */
export class CommitResolver {
  constructor(private readonly configuredCommit?: string) {}

  resolve(): string {
    if (this.configuredCommit) return this.configuredCommit;
    try {
      const result = Bun.spawnSync(["git", "rev-parse", "--short", "HEAD"], {
        cwd: import.meta.dir,
      });
      const commit = result.stdout.toString().trim();
      return result.exitCode === 0 && commit ? commit : UNKNOWN_COMMIT;
    } catch {
      return UNKNOWN_COMMIT;
    }
  }
}
