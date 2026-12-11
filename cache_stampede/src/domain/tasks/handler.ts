import { TaskCache } from "./cache";
import { Task } from "./entity";
import { TaskParser } from "./parser";
import { TaskRepository } from "./repository";

export class TaskHandler {
  constructor(
    private readonly taskParser: TaskParser,
    private readonly taskCache: TaskCache,
    private readonly taskRepository: TaskRepository,
    private readonly stampedeProtection = true,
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

    const loadFromDb = () => this.taskRepository.findById(id);

    if (!this.stampedeProtection) {
      // Naive cache-aside: every concurrent miss goes to the database.
      const task = await loadFromDb();
      if (task) await this.taskCache.setTask(task);
      return task;
    }

    return await this.taskCache.withNoStampede(id, loadFromDb);
  }

  getStats(): { dbReads: number; stampedeProtection: boolean } {
    return {
      dbReads: this.taskRepository.readCount,
      stampedeProtection: this.stampedeProtection,
    };
  }

  async resetStats(id: string): Promise<void> {
    this.taskRepository.resetReadCount();
    await this.taskCache.delTask(id);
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
