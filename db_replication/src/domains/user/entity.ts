import { BaseEntity, type BaseEntityProps } from "@/core/kernel/base-entity";

export interface UserProps extends BaseEntityProps {
  readonly email: string;
  readonly name: string;
}

export class User extends BaseEntity {
  readonly email: string;
  readonly name: string;

  constructor(props: UserProps) {
    super(props);
    this.email = props.email;
    this.name = props.name;
  }

  toJSON() {
    return {
      id: this.id,
      email: this.email,
      name: this.name,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}
