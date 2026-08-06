import { ActionItemStatus, Severity } from "@prisma/client";
import { z } from "zod";
import { booleanQuery, paginationQuery } from "../lib/query.js";

const statusEnum = z.enum(ActionItemStatus);
const priorityEnum = z.enum(Severity);

/** Accept a single status or comma-separated list. */
const statusFilter = z
  .string()
  .min(1)
  .optional()
  .transform((raw, ctx) => {
    if (raw === undefined) return undefined;
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
    const parsed: ActionItemStatus[] = [];
    for (const part of parts) {
      const result = statusEnum.safeParse(part);
      if (!result.success) {
        ctx.addIssue({
          code: "custom",
          message: `Invalid status "${part}". Expected one of: ${Object.values(ActionItemStatus).join(", ")}`,
        });
        return z.NEVER;
      }
      parsed.push(result.data);
    }
    return parsed;
  });

/**
 * Note: flagged filters on persisted DataQualityIssue rows.
 * Flag computation lands in Milestone 4 — until then flagged=true may return [].
 */
export const listActionItemsQuery = paginationQuery
  .extend({
    status: statusFilter,
    priority: priorityEnum.optional(),
    directiveId: z.string().min(1).optional(),
    /** Alias for directiveId (milestone wording: filter by directive). */
    directive: z.string().min(1).optional(),
    flagged: booleanQuery,
  })
  .strict();

export const auditLogQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

/** PATCH /api/action-items/:id/status body */
export const patchActionItemStatusBody = z
  .object({
    status: statusEnum,
    actor: z.string().trim().min(1).max(120).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export type ListActionItemsQuery = z.infer<typeof listActionItemsQuery>;
export type PatchActionItemStatusBody = z.infer<typeof patchActionItemStatusBody>;
