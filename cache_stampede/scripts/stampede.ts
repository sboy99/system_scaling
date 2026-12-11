import { faker } from "@faker-js/faker";

class Stampede {
  private readonly baseUrl = "http://localhost:4000";

  public async createTask(): Promise<void> {
    await this.call("/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: faker.commerce.productName() }),
    });
  }

  public async listTasks(): Promise<any> {
    return this.call("/tasks");
  }

  public async getTask(id: string): Promise<any> {
    return this.call(`/tasks/${id}`);
  }

  private async call(endpoint: string, options?: RequestInit): Promise<any> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, options);
    return response.json();
  }
}

async function main() {
  const stampede = new Stampede();

  const id = "c45a0285-4be5-483f-bba7-b2e76e841d0d";

  setInterval(() => {
    const getTaskPromises = Array.from({ length: 3 }, () =>
      stampede.getTask(id),
    );
    Promise.all(getTaskPromises)
      .then((results) =>
        console.log(`Completed batch: ${results.length} requests`),
      )
      .catch(console.error);
  }, 2000);
}

main().catch(console.error);
