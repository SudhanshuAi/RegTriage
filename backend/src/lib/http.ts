import type { Context } from "hono";
import type { ZodError } from "zod";

export function zodBadRequest(c: Context, error: ZodError, message = "Invalid request") {
  return c.json(
    {
      error: message,
      details: error.flatten(),
    },
    400,
  );
}

export function notFound(c: Context, message: string) {
  return c.json({ error: message }, 404);
}

export function internalError(c: Context, err: unknown) {
  console.error(err);
  return c.json({ error: "Internal server error" }, 500);
}
