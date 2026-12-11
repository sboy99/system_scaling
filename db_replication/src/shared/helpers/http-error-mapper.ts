import { AppError, ValidationError } from "@/core/kernel/errors";
import type { Logger } from "@/core/ports/logger";

export class HttpErrorMapper {
  constructor(private readonly logger: Logger) {}

  toResponse(error: unknown, frameworkCode?: string): Response {
    if (error instanceof AppError) {
      const details = error instanceof ValidationError ? error.details : undefined;
      return this.json(error.status, error.code, error.message, details);
    }
    if (frameworkCode === "NOT_FOUND") return this.json(404, "NOT_FOUND", "Route not found");
    if (frameworkCode === "PARSE") return this.json(400, "VALIDATION_ERROR", "Malformed request body");

    this.logger.error("Unhandled error", { error: String(error) });
    return this.json(500, "INTERNAL", "Internal server error");
  }

  private json(status: number, code: string, message: string, details?: unknown): Response {
    return Response.json({ error: { code, message, details } }, { status });
  }
}
