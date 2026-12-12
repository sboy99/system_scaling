import { z } from "zod";
import { ValidationError } from "@/core/kernel/errors";

const CreateUserSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  name: z.string().trim().min(1).max(100),
});
const IdSchema = z.uuid();

export type CreateUserInput = z.infer<typeof CreateUserSchema>;

export class UserParser {
  parseCreate(body: unknown): CreateUserInput {
    const result = CreateUserSchema.safeParse(body);
    if (!result.success) {
      throw new ValidationError("Invalid user payload", result.error.issues);
    }
    return result.data;
  }

  parseId(id: string): string {
    const result = IdSchema.safeParse(id);
    if (!result.success) throw new ValidationError("Invalid user id");
    return result.data;
  }
}
