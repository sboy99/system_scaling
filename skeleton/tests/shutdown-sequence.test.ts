import { describe, expect, test } from "bun:test";
import { ShutdownSequence } from "@/shared/helpers/shutdown-sequence";

describe("ShutdownSequence", () => {
  test("runs every step in order when all succeed", async () => {
    // Arrange
    const ran: string[] = [];
    const sequence = new ShutdownSequence([
      async () => void ran.push("a"),
      async () => void ran.push("b"),
    ]);

    // Act
    await sequence.run();

    // Assert
    expect(ran).toEqual(["a", "b"]);
  });

  test("keeps running after a failure, then rejects with every failure", async () => {
    // Arrange
    const ran: string[] = [];
    const sequence = new ShutdownSequence([
      async () => {
        throw new Error("redis gone");
      },
      async () => void ran.push("flush"),
      async () => {
        throw new Error("db gone");
      },
    ]);

    // Act
    const outcome = await sequence.run().catch((error: unknown) => error);

    // Assert
    expect(ran).toEqual(["flush"]);
    expect(outcome).toBeInstanceOf(AggregateError);
    expect((outcome as AggregateError).errors.map(String)).toEqual([
      "Error: redis gone",
      "Error: db gone",
    ]);
  });
});
