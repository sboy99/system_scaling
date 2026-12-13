import type { Initializable } from "../ports/initializable";
import type { Consistency } from "./database-manager";

export interface Repository<T> extends Initializable {
  create(entity: T): Promise<void>;
  findById(id: string, consistency?: Consistency): Promise<T | null>;
  findAll(consistency?: Consistency): Promise<T[]>;
}
