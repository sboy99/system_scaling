import type { Consistency } from "./database-manager";

export interface Repository<T> {
  /** Creates the storage structures this repository needs. Safe to call repeatedly. */
  initialize(): Promise<void>;
  create(entity: T): Promise<void>;
  findById(id: string, consistency?: Consistency): Promise<T | null>;
  findAll(consistency?: Consistency): Promise<T[]>;
}
