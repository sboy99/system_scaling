import type { IdGenerator } from "@/core/ports/id-generator";

export class UuidGenerator implements IdGenerator {
  next(): string {
    return crypto.randomUUID();
  }
}
