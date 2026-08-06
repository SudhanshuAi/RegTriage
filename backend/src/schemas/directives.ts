import { z } from "zod";
import { booleanQuery, paginationQuery, parseIsoDate } from "../lib/query.js";

/**
 * Note: hasFlag filters on persisted DataQualityIssue rows.
 * Flag computation lands in Milestone 4 — until then flagged=true may return [].
 */
export const listDirectivesQuery = paginationQuery
  .extend({
    authorityId: z.string().min(1).optional(),
    /** Authority short code, e.g. FDA (resolved to authorityId). */
    authority: z.string().min(1).optional(),
    status: z.string().min(1).optional(),
    hasFlag: booleanQuery,
    q: z.string().optional(),
    effectiveDateFrom: parseIsoDate("effectiveDateFrom"),
    effectiveDateTo: parseIsoDate("effectiveDateTo"),
    publishedFrom: parseIsoDate("publishedFrom"),
    publishedTo: parseIsoDate("publishedTo"),
  })
  .strict();

export type ListDirectivesQuery = z.infer<typeof listDirectivesQuery>;
