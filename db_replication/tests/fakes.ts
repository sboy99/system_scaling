import type { Clock } from "@/core/ports/clock";
import type { IdGenerator } from "@/core/ports/id-generator";
import type { SqlClient } from "@/core/ports/sql-client";
import type { UserCache, UserRepository } from "@/domains/user/contracts";
import type { User } from "@/domains/user/entity";

export class FixedClock implements Clock {
  constructor(private readonly fixed: Date = new Date("2026-01-01T00:00:00.000Z")) {}
  now(): Date {
    return this.fixed;
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;
  next(): string {
    this.counter += 1;
    return `id-${this.counter}`;
  }
}

export class FakeSqlClient implements SqlClient {
  pings = 0;
  constructor(
    readonly name: string,
    private readonly healthy = true,
  ) {}
  async query<T>(): Promise<T[]> {
    return [];
  }
  async execute(): Promise<void> {}
  async transaction<T>(work: (tx: SqlClient) => Promise<T>): Promise<T> {
    return work(this);
  }
  async ping(): Promise<void> {
    this.pings += 1;
    if (!this.healthy) throw new Error(`${this.name} is down`);
  }
  async close(): Promise<void> {}
}

export class InMemoryUserRepository implements UserRepository {
  readonly users: User[] = [];
  findByIdCalls: string[] = [];
  async initialize(): Promise<void> {}
  async create(user: User): Promise<void> {
    this.users.push(user);
  }
  async findById(id: string): Promise<User | null> {
    this.findByIdCalls.push(id);
    return this.users.find((user) => user.id === id) ?? null;
  }
  async findByEmail(email: string): Promise<User | null> {
    return this.users.find((user) => user.email === email) ?? null;
  }
  async findAll(): Promise<User[]> {
    return [...this.users];
  }
}

export class InMemoryUserCache implements UserCache {
  readonly store = new Map<string, User>();
  async get(id: string): Promise<User | null> {
    return this.store.get(id) ?? null;
  }
  async set(user: User): Promise<void> {
    this.store.set(user.id, user);
  }
  async invalidate(id: string): Promise<void> {
    this.store.delete(id);
  }
}
