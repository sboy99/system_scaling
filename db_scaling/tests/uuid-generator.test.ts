import { test, expect } from "bun:test";
import { UuidGenerator } from "@/shared/helpers/uuid-generator";

test("UuidGenerator produces UUIDv7 (RFC 9562)", () => {
  const gen = new UuidGenerator();
  const id = gen.next();

  // Format: xxxxxxxx-xxxx-7xxx-yxxx-xxxxxxxxxxxx
  // version nibble (13th char, 0-indexed 12) = '7'
  // variant bits (17th char, 0-indexed 16) = 8, 9, a, or b (10xx)
  expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});

test("UuidGenerator ids are strictly increasing (monotonic within process)", () => {
  const gen = new UuidGenerator();
  let prev = "";
  for (let i = 0; i < 1000; i++) {
    const curr = gen.next();
    if (prev) {
      expect(curr > prev).toBe(true);
    }
    prev = curr;
  }
});