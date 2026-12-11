import type { IdGenerator } from "@/core/ports/id-generator";
import { randomUUIDv7 } from "bun";

/** Generates time-ordered UUIDv7 identifiers (RFC 9562). */
export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUIDv7();
  }
}
