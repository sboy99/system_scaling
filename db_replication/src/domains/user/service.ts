import { ConflictError, NotFoundError } from "@/core/kernel/errors";
import type { Clock } from "@/core/ports/clock";
import type { IdGenerator } from "@/core/ports/id-generator";
import type { UserCache, UserRepository } from "./contracts";
import { User } from "./entity";
import type { CreateUserInput } from "./parser";

/** Business logic only: no HTTP, no SQL, no cache client. */
export class UserService {
  constructor(
    private readonly repository: UserRepository,
    private readonly cache: UserCache,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async create(input: CreateUserInput): Promise<User> {
    if (await this.repository.findByEmail(input.email)) {
      throw new ConflictError("A user with this email already exists");
    }
    const now = this.clock.now();
    const user = new User({
      id: this.ids.next(),
      email: input.email,
      name: input.name,
      createdAt: now,
      updatedAt: now,
    });
    await Promise.all([
      await this.repository.create(user),
      await this.cache.set(user),
    ]);
    return user;
  }

  async getById(id: string): Promise<User> {
    const cached = await this.cache.get(id);
    if (cached) return cached;

    const user = await this.repository.findById(id, "strong");
    if (!user) throw new NotFoundError(`User ${id} not found`);
    await this.cache.set(user);
    return user;
  }

  /** Listing tolerates staleness, so it reads from replicas when available. */
  async list(): Promise<User[]> {
    return this.repository.findAll("eventual");
  }
}
