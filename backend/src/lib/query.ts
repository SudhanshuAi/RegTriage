import { z } from "zod";

/** Coerce common query-string booleans; reject anything else. */
export const booleanQuery = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((v) => v === true || v === "true" || v === "1")
  .optional();

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const idParam = z.object({
  id: z.string().min(1, "id is required"),
});

export function parseIsoDate(label: string) {
  return z
    .string()
    .optional()
    .refine((v) => v === undefined || !Number.isNaN(Date.parse(v)), {
      message: `${label} must be a valid ISO date`,
    })
    .transform((v) => (v === undefined ? undefined : new Date(v)));
}
