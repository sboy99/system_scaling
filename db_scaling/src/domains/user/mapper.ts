import { User } from "./entity";

export interface UserRow {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export type UserJson = ReturnType<User["toJSON"]>;

export class UserMapper {
  fromRow(row: UserRow): User {
    return new User({
      id: row.id,
      email: row.email,
      name: row.name,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    });
  }

  fromJson(json: UserJson): User {
    return new User({
      id: json.id,
      email: json.email,
      name: json.name,
      createdAt: new Date(json.createdAt),
      updatedAt: new Date(json.updatedAt),
    });
  }
}
