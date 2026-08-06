import type { Prisma } from "@prisma/client";
import { Hono } from "hono";
import { prisma } from "../db.js";
import {
  buildDuplicateReferenceSet,
  flagsForActionItemRow,
  scanDirective,
  withFlags,
  type FlagScanContext,
} from "../lib/dataQuality.js";
import { internalError, notFound, zodBadRequest } from "../lib/http.js";
import { idParam } from "../lib/query.js";
import { listDirectivesQuery } from "../schemas/directives.js";

export const directiveRoutes = new Hono();

async function loadFlagContext(): Promise<FlagScanContext> {
  const refs = await prisma.complianceDirective.findMany({
    select: { referenceCode: true },
  });
  return { duplicateReferenceCodes: buildDuplicateReferenceSet(refs) };
}

directiveRoutes.get("/", async (c) => {
  const parsed = listDirectivesQuery.safeParse(c.req.query());
  if (!parsed.success) return zodBadRequest(c, parsed.error);

  const {
    page,
    pageSize,
    authorityId,
    authority,
    status,
    hasFlag,
    q,
    effectiveDateFrom,
    effectiveDateTo,
    publishedFrom,
    publishedTo,
  } = parsed.data;

  try {
    let resolvedAuthorityId = authorityId;
    if (authority) {
      const auth = await prisma.regulatoryAuthority.findUnique({
        where: { code: authority.toUpperCase() },
        select: { id: true },
      });
      if (!auth) {
        return c.json(
          {
            error: "Invalid query parameters",
            details: { authority: [`Unknown authority code "${authority}"`] },
          },
          400,
        );
      }
      if (authorityId && authorityId !== auth.id) {
        return c.json(
          {
            error: "Invalid query parameters",
            details: {
              authority: ["authority and authorityId refer to different authorities"],
            },
          },
          400,
        );
      }
      resolvedAuthorityId = auth.id;
    }

    const where: Prisma.ComplianceDirectiveWhereInput = {};

    if (resolvedAuthorityId) where.authorityId = resolvedAuthorityId;
    if (status) where.status = status;

    if (effectiveDateFrom || effectiveDateTo) {
      where.effectiveDate = {};
      if (effectiveDateFrom) where.effectiveDate.gte = effectiveDateFrom;
      if (effectiveDateTo) where.effectiveDate.lte = effectiveDateTo;
    }

    if (publishedFrom || publishedTo) {
      where.publishedAt = {};
      if (publishedFrom) where.publishedAt.gte = publishedFrom;
      if (publishedTo) where.publishedAt.lte = publishedTo;
    }

    if (q && q.trim()) {
      const term = q.trim();
      where.OR = [
        { title: { contains: term, mode: "insensitive" } },
        { referenceCode: { contains: term, mode: "insensitive" } },
        { summary: { contains: term, mode: "insensitive" } },
      ];
    }

    const include = {
      authority: {
        select: { id: true, code: true, name: true, region: true },
      },
      _count: { select: { actionItems: true } },
    } as const;

    const ctx = await loadFlagContext();

    // hasFlag requires computed flags — scan then paginate in memory (dataset is small).
    if (hasFlag === true) {
      const all = await prisma.complianceDirective.findMany({
        where,
        include,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      });
      const flagged = all
        .map((row) => withFlags(row, scanDirective(row, ctx)))
        .filter((row) => row.flags.length > 0);

      const total = flagged.length;
      const skip = (page - 1) * pageSize;
      const data = flagged.slice(skip, skip + pageSize);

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
      prisma.complianceDirective.count({ where }),
      prisma.complianceDirective.findMany({
        where,
        include,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip,
        take: pageSize,
      }),
    ]);

    const data = rows.map((row) => withFlags(row, scanDirective(row, ctx)));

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

directiveRoutes.get("/:id", async (c) => {
  const parsed = idParam.safeParse({ id: c.req.param("id") });
  if (!parsed.success) return zodBadRequest(c, parsed.error);

  try {
    const directive = await prisma.complianceDirective.findUnique({
      where: { id: parsed.data.id },
      include: {
        authority: true,
        actionItems: {
          orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
        },
      },
    });

    if (!directive) return notFound(c, `Directive ${parsed.data.id} not found`);

    const ctx = await loadFlagContext();
    const flags = scanDirective(directive, ctx);
    const actionItems = directive.actionItems.map((item) =>
      withFlags(item, flagsForActionItemRow(item, directive, ctx)),
    );

    return c.json({
      data: {
        ...withFlags(directive, flags),
        actionItems,
      },
    });
  } catch (err) {
    return internalError(c, err);
  }
});
