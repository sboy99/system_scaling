import z from "zod";
import { Task } from "./entity";

export class TaskParser {
  private readonly createTaskSchema = z.object({
    name: z.string(),
    status: z
      .enum(["pending", "running", "completed", "failed"])
      .optional()
      .default("pending"),
  });

  private readonly updateTaskSchema = z.object({
    name: z.string().optional(),
    status: z
      .enum(["pending", "running", "completed", "failed"])
      .optional(),
  });

  public async toCreateTask(input: unknown): Promise<Task> {
    const parsed = this.createTaskSchema.parse(input);
    return new Task(parsed);
  }

  public async toUpdateTask(input: unknown): Promise<Partial<Task>> {
    const parsed = this.updateTaskSchema.parse(input);
    return parsed;
  }
}
