/** Runs cleanup steps in order. A failing step never stops the rest. */
export class ShutdownSequence {
  constructor(private readonly steps: readonly (() => Promise<void>)[]) {}

  /** Rejects with an AggregateError of every failure once all steps have run. */
  async run(): Promise<void> {
    const failures: unknown[] = [];
    for (const step of this.steps) {
      try {
        await step();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length > 0) throw new AggregateError(failures, "Shutdown failed");
  }
}
