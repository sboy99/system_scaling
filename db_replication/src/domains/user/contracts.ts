import type { Consistency } from "@/core/contracts/database-manager";
import type { Repository } from "@/core/contracts/repository";
import type { User } from "./entity";

export interface UserRepository extends Repository<User> {
  findByEmail(email: string): Promise<User | null>;
}

export interface UserCache {
  get(id: string): Promise<User | null>;
  set(user: User): Promise<void>;
  invalidate(id: string): Promise<void>;
}

export type { Consistency };
