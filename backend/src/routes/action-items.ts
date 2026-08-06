import type { Prisma } from "@prisma/client";
import { AuditAction } from "@prisma/client";
import { Hono } from "hono";
import { prisma } from "../db.js";
import {
  buildDuplicateReferenceSet,
  flagsForActionItemRow,
  withFlags,
  type FlagScanContext,
} from "../lib/dataQuality.js";
import { internalError, notFound, zodBadRequest } from "../lib/http.js";
import { idParam } from "../lib/query.js";
import {
  auditLogQuery,
  listActionItemsQuery,
  patchActionItemStatusBody,
} from "../schemas/action-items.js";

export const actionItemRoutes = new Hono();

const actionItemInclude = {
  directive: {
    select: {
      id: true,
      referenceCode: true,
      title: true,
      status: true,
      severity: true,
      effectiveDate: true,
      authority: {
        select: { id: true, code: true, name: true, region: true },
      },
    },
  },
} as const;

async function loadFlagContext(): Promise<FlagScanContext> {
  const refs = await prisma.complianceDirective.findMany({
    select: { referenceCode: true },
  });
  return { duplicateReferenceCodes: buildDuplicateReferenceSet(refs) };
}

actionItemRoutes.get("/", async (c) => {
  const parsed = listActionItemsQuery.safeParse(c.req.query());
  if (!parsed.success) return zodBadRequest(c, parsed.error);

  const { page, pageSize, status, priority, directiveId, directive, flagged } =
    parsed.data;

  try {
    const resolvedDirectiveId = directiveId ?? directive;
    if (directiveId && directive && directiveId !== directive) {
      return c.json(
        {
          error: "Invalid query parameters",
          details: {
            directive: ["directive and directiveId refer to different ids"],
          },
        },
        400,
      );
    }

    const where: Prisma.ActionItemWhereInput = {};

    if (status && status.length === 1) where.status = status[0];
    else if (status && status.length > 1) where.status = { in: status };

    if (priority) where.priority = priority;
    if (resolvedDirectiveId) where.directiveId = resolvedDirectiveId;

    const ctx = await loadFlagContext();

    // flagged requires computed flags (action + parent directive) — scan then paginate.
    if (flagged === true) {
      const all = await prisma.actionItem.findMany({
        where,
        include: actionItemInclude,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      });
      const withComputed = all.map((row) =>
        withFlags(row, flagsForActionItemRow(row, row.directive, ctx)),
      );
      const onlyFlagged = withComputed.filter((row) => row.flags.length > 0);
      const total = onlyFlagged.length;
      const skip = (page - 1) * pageSize;
      const data = onlyFlagged.slice(skip, skip + pageSize);

      return c.json({
        data,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
        },
      });
    }

    const skip = (page - 1) * pageSize;
    const [total, rows] = await Promise.all([
      prisma.actionItem.count({ where }),
      prisma.actionItem.findMany({
        where,
        include: actionItemInclude,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip,
        take: pageSize,
      }),
    ]);

    const data = rows.map((row) =>
      withFlags(row, flagsForActionItemRow(row, row.directive, ctx)),
    );

    return c.json({
      data,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (err) {
    return internalError(c, err);
  }
});

actionItemRoutes.patch("/:id/status", async (c) => {
  const idParsed = idParam.safeParse({ id: c.req.param("id") });
  if (!idParsed.success) return zodBadRequest(c, idParsed.error);

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json(
      {
        error: "Invalid JSON body",
        details: { body: ["Expected a JSON object"] },
      },
      400,
    );
  }

  const bodyParsed = patchActionItemStatusBody.safeParse(rawBody);
  if (!bodyParsed.success) {
    return zodBadRequest(c, bodyParsed.error, "Invalid status transition body");
  }

  const { status: newStatus, actor, note } = bodyParsed.data;
  const actionItemId = idParsed.data.id;

  try {
    const existing = await prisma.actionItem.findUnique({
      where: { id: actionItemId },
      include: actionItemInclude,
    });

    if (!existing) {
      return notFound(c, `Action item ${actionItemId} not found`);
    }

    const oldStatus = existing.status;
    if (oldStatus === newStatus) {
      return c.json(
        {
          error: "Invalid status transition",
          details: {
            status: [
              `Action item is already ${oldStatus}; choose a different status`,
            ],
          },
        },
        400,
      );
    }

    const changedAt = new Date();

    const { updated, audit } = await prisma.$transaction(async (tx) => {
      const updatedRow = await tx.actionItem.update({
        where: { id: actionItemId },
        data: { status: newStatus },
        include: actionItemInclude,
      });

      const auditRow = await tx.auditLog.create({
        data: {
          action: AuditAction.STATUS_CHANGE,
          entityType: "ActionItem",
          entityId: actionItemId,
          actionItemId,
          directiveId: updatedRow.directiveId,
          fromValue: oldStatus,
          toValue: newStatus,
          actor: actor ?? "officer",
          note: note ?? `Status changed from ${oldStatus} to ${newStatus}`,
          createdAt: changedAt,
        },
      });

      return { updated: updatedRow, audit: auditRow };
    });

    const ctx = await loadFlagContext();

    return c.json({
      data: withFlags(
        updated,
        flagsForActionItemRow(updated, updated.directive, ctx),
      ),
      audit: {
        id: audit.id,
        old_status: audit.fromValue,
        new_status: audit.toValue,
        changed_at: audit.createdAt,
        actor: audit.actor,
        note: audit.note,
        action: audit.action,
      },
    });
  } catch (err) {
    return internalError(c, err);
  }
});

actionItemRoutes.get("/:id/audit-log", async (c) => {
  const idParsed = idParam.safeParse({ id: c.req.param("id") });
  if (!idParsed.success) return zodBadRequest(c, idParsed.error);

  const queryParsed = auditLogQuery.safeParse(c.req.query());
  if (!queryParsed.success) return zodBadRequest(c, queryParsed.error);

  try {
    const actionItem = await prisma.actionItem.findUnique({
      where: { id: idParsed.data.id },
      select: { id: true },
    });
    if (!actionItem) {
      return notFound(c, `Action item ${idParsed.data.id} not found`);
    }

    const logs = await prisma.auditLog.findMany({
      where: {
        OR: [
          { actionItemId: actionItem.id },
          { entityType: "ActionItem", entityId: actionItem.id },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: queryParsed.data.limit,
    });

    return c.json({
      data: logs,
      meta: { actionItemId: actionItem.id, count: logs.length },
    });
  } catch (err) {
    return internalError(c, err);
  }
});
