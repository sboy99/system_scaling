import { BaseEntity } from "@/shared";

export class Task extends BaseEntity {
  public name: string;
  public status: "pending" | "running" | "completed" | "failed";

  constructor(obj?: Partial<Task>) {
    super(obj);
    this.name = obj?.name ?? "";
    this.status = obj?.status ?? "pending";
  }
}
