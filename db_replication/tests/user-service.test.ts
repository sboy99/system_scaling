import { beforeEach, describe, expect, test } from "bun:test";
import { ConflictError, NotFoundError } from "@/core/kernel/errors";
import { UserService } from "@/domains/user/service";
import { FixedClock, InMemoryUserCache, InMemoryUserRepository, SequentialIdGenerator } from "./fakes";

describe("UserService", () => {
  let repository: InMemoryUserRepository;
  let cache: InMemoryUserCache;
  let service: UserService;

  beforeEach(() => {
    repository = new InMemoryUserRepository();
    cache = new InMemoryUserCache();
    service = new UserService(repository, cache, new SequentialIdGenerator(), new FixedClock());
  });

  test("creates a user and warms the cache", async () => {
    const user = await service.create({ email: "a@b.co", name: "Ada" });
    expect(user.id).toBe("id-1");
    expect(repository.users).toHaveLength(1);
    expect(cache.store.has("id-1")).toBe(true);
  });

  test("rejects a duplicate email", async () => {
    await service.create({ email: "a@b.co", name: "Ada" });
    await expect(service.create({ email: "a@b.co", name: "Other" })).rejects.toBeInstanceOf(ConflictError);
  });

  test("serves a cached user without touching the repository", async () => {
    const user = await service.create({ email: "a@b.co", name: "Ada" });
    await service.getById(user.id);
    expect(repository.findByIdCalls).toHaveLength(0);
  });

  test("reads through to the repository on a cache miss and refills the cache", async () => {
    const user = await service.create({ email: "a@b.co", name: "Ada" });
    await cache.invalidate(user.id);
    await service.getById(user.id);
    expect(repository.findByIdCalls).toEqual([user.id]);
    expect(cache.store.has(user.id)).toBe(true);
  });

  test("throws NotFoundError for an unknown id", async () => {
    await expect(service.getById("missing")).rejects.toBeInstanceOf(NotFoundError);
  });
});
