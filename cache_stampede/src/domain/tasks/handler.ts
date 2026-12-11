import { TaskCache } from "./cache";
import { Task } from "./entity";
import { TaskParser } from "./parser";
import { TaskRepository } from "./repository";

export class TaskHandler {
  constructor(
    private readonly taskParser: TaskParser,
    private readonly taskCache: TaskCache,
    private readonly taskRepository: TaskRepository,
  ) {}

  async handleCreate(input: unknown): Promise<void> {
    const task = await this.taskParser.toCreateTask(input);
    await Promise.all([
      this.taskCache.setTask(task),
      this.taskRepository.save(task),
    ]);
  }

  async handleFindAll(): Promise<Task[]> {
    return await this.taskRepository.findAll();
  }

  async handleFindById(id: string): Promise<Task | undefined> {
    // Early exit: if chache hit in the first place then why locking and blocking others.
    const cTask = await this.taskCache.getTask(id);
    if (cTask) return cTask;

    return await this.taskCache.withNoStampede(id, async () => {
      return this.taskRepository.findById(id);
    });
  }

  async handleUpdate(id: string, input: unknown): Promise<Task | undefined> {
    const existingTask = await this.taskRepository.findById(id);
    if (!existingTask) {
      return undefined;
    }

    const updateData = await this.taskParser.toUpdateTask(input);
    const updatedTask = new Task({ ...existingTask, ...updateData });
    await this.taskRepository.save(updatedTask);
    return updatedTask;
  }

  async handleDelete(id: string): Promise<void> {
    await this.taskRepository.delete(id);
  }
}
