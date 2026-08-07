/**
 * RegTriage database seed — clean bulk data + 7 intentional edge cases.
 *
 * Field note: schema uses `referenceCode` (plan name for "directive_code").
 */
import { faker } from "@faker-js/faker";
import {
  ActionItemStatus,
  AuditAction,
  DirectiveStatus,
  DirectiveType,
  PrismaClient,
  Region,
  Severity,
} from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_ACTION_STATUS: ActionItemStatus = ActionItemStatus.PENDING;

/** Canonical reference pattern used by clean rows (and by later quality checks). */
const CLEAN_REF = /^[A-Z]{2,10}-\d{4}-[\w.-]+$/;

const AUTHORITY_DEFS: Array<{
  code: string;
  name: string;
  region: Region;
  website: string;
}> = [
  {
    code: "FDA",
    name: "U.S. Food and Drug Administration",
    region: Region.US,
    website: "https://www.fda.gov",
  },
  {
    code: "EMA",
    name: "European Medicines Agency",
    region: Region.EU,
    website: "https://www.ema.europa.eu",
  },
  {
    code: "MHRA",
    name: "Medicines and Healthcare products Regulatory Agency",
    region: Region.UK,
    website: "https://www.gov.uk/mhra",
  },
  {
    code: "PMDA",
    name: "Pharmaceuticals and Medical Devices Agency",
    region: Region.JP,
    website: "https://www.pmda.go.jp",
  },
  {
    code: "HC",
    name: "Health Canada",
    region: Region.CA,
    website: "https://www.canada.ca/en/health-canada.html",
  },
];

function cleanReferenceCode(authorityCode: string): string {
  const year = faker.date.past({ years: 4 }).getFullYear();
  return `${authorityCode}-${year}-${faker.string.alphanumeric({ length: 6, casing: "upper" })}`;
}

function pick<T>(values: T[]): T {
  return values[faker.number.int({ min: 0, max: values.length - 1 })]!;
}

async function main() {
  faker.seed(20260806);

  // Wipe in FK-safe order for idempotent re-seeds.
  await prisma.auditLog.deleteMany();
  await prisma.dataQualityIssue.deleteMany();
  await prisma.actionItem.deleteMany();
  await prisma.complianceDirective.deleteMany();
  await prisma.regulatoryAuthority.deleteMany();

  const authorities = [];
  for (const def of AUTHORITY_DEFS) {
    authorities.push(
      await prisma.regulatoryAuthority.create({
        data: def,
      }),
    );
  }

  const directiveTypes = Object.values(DirectiveType);
  const severities = Object.values(Severity);
  const directiveStatuses = Object.values(DirectiveStatus);
  const actionStatuses = Object.values(ActionItemStatus);

  // -------------------------------------------------------------------------
  // EDGE CASE 1 — ACTIVE directive(s) with effectiveDate: null
  // Real world: guidance marked active/published without a clear effective date.
  // -------------------------------------------------------------------------
  const edge1MissingEffective = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[0]!.id,
      referenceCode: cleanReferenceCode("FDA"),
      title: "[EDGE-1] ACTIVE guidance missing effective date",
      summary: "Seeded with status ACTIVE and effectiveDate null.",
      directiveType: DirectiveType.GUIDANCE,
      status: DirectiveStatus.ACTIVE,
      severity: Severity.HIGH,
      effectiveDate: null,
      publishedAt: faker.date.recent({ days: 90 }),
      sourceUrl: "https://www.fda.gov/example/edge-1",
    },
  });

  // -------------------------------------------------------------------------
  // EDGE CASE 2 — status holds a raw string that is NOT a valid DirectiveStatus
  //
  // Trick: Postgres + Prisma enums reject unknown labels, so ComplianceDirective.status
  // was migrated from enum DirectiveStatus → String. We still insert via $executeRaw
  // (bypassing Prisma client enum helpers) to simulate a legacy ETL writing garbage
  // straight into the status column. App code should treat anything outside
  // DirectiveStatus as corrupt.
  // -------------------------------------------------------------------------
  const edge2Id = `c${faker.string.alphanumeric({ length: 24, casing: "lower" })}`;
  const edge2AuthorityId = authorities[1]!.id;
  const edge2Ref = cleanReferenceCode("EMA");
  const edge2Published = new Date("2024-06-15T00:00:00.000Z");
  await prisma.$executeRaw`
    INSERT INTO "ComplianceDirective" (
      "id",
      "authorityId",
      "referenceCode",
      "title",
      "summary",
      "directiveType",
      "status",
      "severity",
      "effectiveDate",
      "publishedAt",
      "sourceUrl",
      "createdAt",
      "updatedAt"
    ) VALUES (
      ${edge2Id},
      ${edge2AuthorityId},
      ${edge2Ref},
      ${"[EDGE-2] Legacy garbage status value"},
      ${"Status column intentionally set to ARCHIVED_LEGACY_JUNK via raw SQL."},
      ${"WARNING_LETTER"}::"DirectiveType",
      ${"ARCHIVED_LEGACY_JUNK"},
      ${"MEDIUM"}::"Severity",
      ${edge2Published},
      ${edge2Published},
      ${"https://www.ema.europa.eu/example/edge-2"},
      NOW(),
      NOW()
    )
  `;
  const edge2InvalidStatus = await prisma.complianceDirective.findUniqueOrThrow({
    where: { id: edge2Id },
  });

  // -------------------------------------------------------------------------
  // EDGE CASE 3 — malformed / inconsistent referenceCode ("directive_code") formats
  // Real world: OCR / PDF copy-paste producing codes that fail the clean pattern.
  // -------------------------------------------------------------------------
  const edge3MalformedRefs = await Promise.all([
    prisma.complianceDirective.create({
      data: {
        authorityId: authorities[0]!.id,
        referenceCode: "FDA-- /?? 2024",
        title: "[EDGE-3a] Malformed reference (symbols/spaces)",
        summary: "referenceCode does not match AUTHORITY-YEAR-TOKEN.",
        directiveType: DirectiveType.RECALL,
        status: DirectiveStatus.ACTIVE,
        severity: Severity.CRITICAL,
        effectiveDate: faker.date.recent({ days: 60 }),
        publishedAt: faker.date.recent({ days: 90 }),
      },
    }),
    prisma.complianceDirective.create({
      data: {
        authorityId: authorities[2]!.id,
        referenceCode: "   ",
        title: "[EDGE-3b] Whitespace-only reference code",
        summary: "Blank-ish directive_code / referenceCode.",
        directiveType: DirectiveType.GMP_ALERT,
        status: DirectiveStatus.ACTIVE,
        severity: Severity.HIGH,
        effectiveDate: faker.date.recent({ days: 30 }),
        publishedAt: faker.date.recent({ days: 45 }),
      },
    }),
  ]);

  // -------------------------------------------------------------------------
  // EDGE CASE 4 — empty or whitespace-only title / summary
  // Real world: incomplete import from an external regulatory feed.
  // -------------------------------------------------------------------------
  const edge4EmptyTitle = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[3]!.id,
      referenceCode: cleanReferenceCode("PMDA"),
      title: "   ",
      summary: "",
      directiveType: DirectiveType.LABELING_UPDATE,
      status: DirectiveStatus.ACTIVE,
      severity: Severity.MEDIUM,
      effectiveDate: faker.date.recent({ days: 40 }),
      publishedAt: faker.date.recent({ days: 50 }),
    },
  });

  // -------------------------------------------------------------------------
  // EDGE CASE 6 parent — WITHDRAWN directive that will keep PENDING actions
  // (action rows created below; see EDGE CASE 6 comment there)
  // -------------------------------------------------------------------------
  const edge6Withdrawn = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[4]!.id,
      referenceCode: cleanReferenceCode("HC"),
      title: "[EDGE-6] WITHDRAWN directive with open PENDING actions",
      summary: "Parent withdrawn; child actions remain PENDING.",
      directiveType: DirectiveType.GUIDANCE,
      status: DirectiveStatus.WITHDRAWN,
      severity: Severity.HIGH,
      effectiveDate: faker.date.past({ years: 1 }),
      publishedAt: faker.date.past({ years: 1 }),
    },
  });

  // -------------------------------------------------------------------------
  // EDGE CASE 7 — duplicate-looking directives (same referenceCode, different rows)
  // Real world: same letter ingested twice under slightly different titles.
  // -------------------------------------------------------------------------
  const duplicateRef = "FDA-2023-DUP001";
  const edge7DupA = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[0]!.id,
      referenceCode: duplicateRef,
      title: "[EDGE-7a] Duplicate reference — first ingest",
      summary: "Shares referenceCode with EDGE-7b.",
      directiveType: DirectiveType.WARNING_LETTER,
      status: DirectiveStatus.ACTIVE,
      severity: Severity.HIGH,
      effectiveDate: new Date("2023-04-01T00:00:00.000Z"),
      publishedAt: new Date("2023-03-15T00:00:00.000Z"),
    },
  });
  const edge7DupB = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[0]!.id,
      referenceCode: duplicateRef,
      title: "[EDGE-7b] Duplicate reference — second ingest",
      summary: "Shares referenceCode with EDGE-7a.",
      directiveType: DirectiveType.WARNING_LETTER,
      status: DirectiveStatus.ACTIVE,
      severity: Severity.MEDIUM,
      effectiveDate: new Date("2023-04-02T00:00:00.000Z"),
      publishedAt: new Date("2023-03-16T00:00:00.000Z"),
    },
  });

  // -------------------------------------------------------------------------
  // EDGE CASE 5 parent — known effectiveDate so we can attach an earlier dueDate
  // -------------------------------------------------------------------------
  const edge5Effective = new Date("2025-06-01T00:00:00.000Z");
  const edge5DueBeforeEffective = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[1]!.id,
      referenceCode: cleanReferenceCode("EMA"),
      title: "[EDGE-5] Directive whose action dueDate precedes effectiveDate",
      summary: "Child action dueDate is intentionally earlier than this effectiveDate.",
      directiveType: DirectiveType.GUIDANCE,
      status: DirectiveStatus.ACTIVE,
      severity: Severity.MEDIUM,
      effectiveDate: edge5Effective,
      publishedAt: new Date("2025-05-01T00:00:00.000Z"),
    },
  });

  // -------------------------------------------------------------------------
  // EDGE CASE 8 parent — CRITICAL directive used for MISSING_DEADLINE action
  // -------------------------------------------------------------------------
  const edge8MissingDeadlineParent = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[0]!.id,
      referenceCode: cleanReferenceCode("FDA"),
      title: "[EDGE-8] Parent for HIGH/CRITICAL action with null dueDate",
      summary: "Child action intentionally has dueDate null while priority is CRITICAL.",
      directiveType: DirectiveType.RECALL,
      status: DirectiveStatus.ACTIVE,
      severity: Severity.CRITICAL,
      effectiveDate: faker.date.recent({ days: 20 }),
      publishedAt: faker.date.recent({ days: 30 }),
    },
  });

  // -------------------------------------------------------------------------
  // EDGE CASE 9 parent — CRITICAL severity paired with LOW-priority action
  // -------------------------------------------------------------------------
  const edge9SeverityMismatch = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[2]!.id,
      referenceCode: cleanReferenceCode("MHRA"),
      title: "[EDGE-9] CRITICAL directive with LOW-priority action pairing",
      summary: "Severity rank delta ≥ 2 vs child action priority.",
      directiveType: DirectiveType.WARNING_LETTER,
      status: DirectiveStatus.ACTIVE,
      severity: Severity.CRITICAL,
      effectiveDate: faker.date.recent({ days: 25 }),
      publishedAt: faker.date.recent({ days: 35 }),
    },
  });

  // -------------------------------------------------------------------------
  // EDGE CASE 10 parent — DRAFT directive that still has open (non-DISMISSED) work
  // -------------------------------------------------------------------------
  const edge10OrphanDraft = await prisma.complianceDirective.create({
    data: {
      authorityId: authorities[3]!.id,
      referenceCode: cleanReferenceCode("PMDA"),
      title: "[EDGE-10] DRAFT directive with non-dismissed orphan action",
      summary: "Draft instruments should not yet generate open work items.",
      directiveType: DirectiveType.GUIDANCE,
      status: DirectiveStatus.DRAFT,
      severity: Severity.MEDIUM,
      effectiveDate: null,
      publishedAt: null,
    },
  });

  const specialDirectives = [
    edge1MissingEffective,
    edge2InvalidStatus,
    ...edge3MalformedRefs,
    edge4EmptyTitle,
    edge6Withdrawn,
    edge7DupA,
    edge7DupB,
    edge5DueBeforeEffective,
    edge8MissingDeadlineParent,
    edge9SeverityMismatch,
    edge10OrphanDraft,
  ];

  // Fill remaining directives up to ~40 total.
  const TARGET_DIRECTIVES = 40;
  const cleanDirectives = [];
  for (let i = specialDirectives.length; i < TARGET_DIRECTIVES; i++) {
    const authority = pick(authorities);
    const effectiveDate = faker.date.between({
      from: "2022-01-01T00:00:00.000Z",
      to: "2026-06-01T00:00:00.000Z",
    });
    cleanDirectives.push(
      await prisma.complianceDirective.create({
        data: {
          authorityId: authority.id,
          referenceCode: cleanReferenceCode(authority.code),
          title: faker.helpers.arrayElement([
            `Updated CMC expectations for ${faker.science.chemicalElement().name}`,
            `Post-approval change pathway — ${faker.company.buzzNoun()}`,
            `Inspection readiness note: ${faker.commerce.productName()}`,
            `Labeling alignment for ${faker.commerce.productMaterial()} products`,
          ]),
          summary: faker.lorem.paragraph(),
          directiveType: pick(directiveTypes),
          status: pick(directiveStatuses),
          severity: pick(severities),
          effectiveDate,
          publishedAt: faker.date.recent({ days: 200 }),
          sourceUrl: faker.internet.url(),
        },
      }),
    );
  }

  const allDirectives = [...specialDirectives, ...cleanDirectives];

  const actionItems = [];
  const auditLogs: Array<{
    action: AuditAction;
    entityType: string;
    entityId: string;
    actionItemId: string;
    directiveId: string;
    fromValue: string;
    toValue: string;
    actor: string;
    note: string;
  }> = [];

  function queueAction(data: {
    directiveId: string;
    title: string;
    description?: string;
    status: ActionItemStatus;
    assignee?: string;
    dueDate?: Date | null;
    priority: Severity;
  }) {
    return { ...data, description: data.description ?? faker.lorem.sentence() };
  }

  const pendingCreates: ReturnType<typeof queueAction>[] = [];

  // -------------------------------------------------------------------------
  // EDGE CASE 5 — action dueDate earlier than parent directive effectiveDate
  // Real world: remediation deadline scheduled before the rule legally applies.
  // -------------------------------------------------------------------------
  pendingCreates.push(
    queueAction({
      directiveId: edge5DueBeforeEffective.id,
      title: "[EDGE-5] Remediate SOP before directive effective date",
      status: ActionItemStatus.PENDING,
      assignee: "A. Chen",
      dueDate: new Date("2025-01-15T00:00:00.000Z"), // before 2025-06-01 effectiveDate
      priority: Severity.HIGH,
    }),
  );

  // -------------------------------------------------------------------------
  // EDGE CASE 6 — PENDING action items on a WITHDRAWN directive
  // Real world: directive pulled back; open work never closed out.
  // -------------------------------------------------------------------------
  pendingCreates.push(
    queueAction({
      directiveId: edge6Withdrawn.id,
      title: "[EDGE-6a] Close gap assessment still PENDING on withdrawn directive",
      status: ActionItemStatus.PENDING,
      assignee: "B. Okonkwo",
      dueDate: faker.date.soon({ days: 30 }),
      priority: Severity.HIGH,
    }),
    queueAction({
      directiveId: edge6Withdrawn.id,
      title: "[EDGE-6b] Notify QA — still PENDING on withdrawn directive",
      status: ActionItemStatus.PENDING,
      assignee: "C. Patel",
      dueDate: faker.date.soon({ days: 45 }),
      priority: Severity.MEDIUM,
    }),
  );

  // -------------------------------------------------------------------------
  // EDGE CASE 8 — HIGH/CRITICAL priority, null dueDate, non-terminal status
  // Real world: urgent work logged from a meeting with no deadline captured.
  // -------------------------------------------------------------------------
  pendingCreates.push(
    queueAction({
      directiveId: edge8MissingDeadlineParent.id,
      title: "[EDGE-8] CRITICAL action missing dueDate",
      status: ActionItemStatus.PENDING,
      assignee: "D. Nguyen",
      dueDate: null,
      priority: Severity.CRITICAL,
    }),
  );

  // -------------------------------------------------------------------------
  // EDGE CASE 9 — INVALID_SEVERITY_PAIRING (CRITICAL parent vs LOW action)
  // Real world: triage priority drifted from the directive's stated severity.
  // -------------------------------------------------------------------------
  pendingCreates.push(
    queueAction({
      directiveId: edge9SeverityMismatch.id,
      title: "[EDGE-9] LOW priority action on CRITICAL directive",
      status: ActionItemStatus.IN_REVIEW,
      assignee: "E. Rossi",
      dueDate: faker.date.soon({ days: 20 }),
      priority: Severity.LOW,
    }),
  );

  // -------------------------------------------------------------------------
  // EDGE CASE 10 — ORPHAN_ACTION on DRAFT directive (not DISMISSED)
  // Real world: work opened against a draft instrument that is not yet in force.
  // -------------------------------------------------------------------------
  pendingCreates.push(
    queueAction({
      directiveId: edge10OrphanDraft.id,
      title: "[EDGE-10] Open action on DRAFT directive",
      status: ActionItemStatus.PENDING,
      assignee: "F. Okada",
      dueDate: faker.date.soon({ days: 40 }),
      priority: Severity.MEDIUM,
    }),
  );

  const skipGenericCoverage = new Set([
    edge5DueBeforeEffective.id,
    edge6Withdrawn.id,
    edge8MissingDeadlineParent.id,
    edge9SeverityMismatch.id,
    edge10OrphanDraft.id,
  ]);

  // Attach at least one action to each remaining special directive so triage has coverage.
  for (const d of specialDirectives) {
    if (skipGenericCoverage.has(d.id)) continue;
    pendingCreates.push(
      queueAction({
        directiveId: d.id,
        title: `Review implications — ${d.referenceCode.trim() || "blank-ref"}`,
        status: ActionItemStatus.PENDING,
        assignee: faker.person.fullName(),
        dueDate: faker.date.soon({ days: 60 }),
        // Keep within 1 severity rank of parent to avoid accidental INVALID_SEVERITY_PAIRING
        priority: d.severity,
      }),
    );
  }

  const severityByRank = [Severity.LOW, Severity.MEDIUM, Severity.HIGH, Severity.CRITICAL];
  function nearbyPriority(parentSeverity: Severity): Severity {
    const rank = severityByRank.indexOf(parentSeverity);
    const options = severityByRank.filter((_, i) => Math.abs(i - rank) <= 1);
    return pick(options);
  }

  // Fill to ~80 action items across clean directives only.
  // Never attach filler rows to intentional EDGE parents (keeps flags crisp in the UI).
  const reservedDirectiveIds = new Set(specialDirectives.map((d) => d.id));
  const fillerDirectives =
    cleanDirectives.length > 0
      ? cleanDirectives
      : allDirectives.filter((d) => !reservedDirectiveIds.has(d.id));

  const TARGET_ACTIONS = 80;
  let guard = 0;
  while (pendingCreates.length < TARGET_ACTIONS && guard < 500) {
    guard += 1;
    if (fillerDirectives.length === 0) break;
    const directive = pick(fillerDirectives);
    let status = pick(actionStatuses);
    if (
      directive.status === DirectiveStatus.WITHDRAWN &&
      (status === ActionItemStatus.PENDING ||
        status === ActionItemStatus.IN_REVIEW ||
        status === ActionItemStatus.BLOCKED)
    ) {
      status = pick([ActionItemStatus.RESOLVED, ActionItemStatus.DISMISSED]);
    }
    if (
      directive.status === DirectiveStatus.DRAFT &&
      status !== ActionItemStatus.DISMISSED
    ) {
      status = ActionItemStatus.DISMISSED;
    }
    if (directive.status === DirectiveStatus.SUPERSEDED && status !== ActionItemStatus.DISMISSED && status !== ActionItemStatus.RESOLVED) {
      status = pick([ActionItemStatus.RESOLVED, ActionItemStatus.DISMISSED]);
    }

    const priority = nearbyPriority(directive.severity);
    // Always give due dates on clean HIGH/CRITICAL rows so only EDGE-8 shows MISSING_DEADLINE
    const dueDate =
      status === ActionItemStatus.RESOLVED || status === ActionItemStatus.DISMISSED
        ? faker.date.recent({ days: 40 })
        : faker.date.soon({ days: 90 });

    pendingCreates.push(
      queueAction({
        directiveId: directive.id,
        title: faker.helpers.arrayElement([
          "Update controlled SOP and train impacted roles",
          "Assess labeling artwork against new directive",
          "Confirm CAPA owner and evidence pack",
          "Map directive to product family matrix",
          "Schedule quality council review",
        ]),
        status,
        assignee: faker.person.fullName(),
        dueDate,
        priority,
      }),
    );
  }

  for (const data of pendingCreates.slice(0, TARGET_ACTIONS)) {
    const item = await prisma.actionItem.create({ data });
    actionItems.push(item);

    // AuditLog for every action seeded with a non-default (non-PENDING) status.
    if (item.status !== DEFAULT_ACTION_STATUS) {
      auditLogs.push({
        action: AuditAction.STATUS_CHANGE,
        entityType: "ActionItem",
        entityId: item.id,
        actionItemId: item.id,
        directiveId: item.directiveId,
        fromValue: DEFAULT_ACTION_STATUS,
        toValue: item.status,
        actor: "seed",
        note: "Seeded non-default status — synthetic prior transition.",
      });
    }
  }

  if (auditLogs.length > 0) {
    await prisma.auditLog.createMany({ data: auditLogs });
  }

  // Sanity stats for the seed run output.
  const malformedCount = edge3MalformedRefs.filter(
    (d) => !CLEAN_REF.test(d.referenceCode.trim()),
  ).length;

  console.log(
    JSON.stringify(
      {
        authorities: authorities.length,
        directives: allDirectives.length,
        actionItems: actionItems.length,
        auditLogs: auditLogs.length,
        edgeCases: {
          edge1_missingEffectiveActive: edge1MissingEffective.id,
          edge2_invalidStatus: edge2InvalidStatus.id,
          edge2_statusValue: edge2InvalidStatus.status,
          edge3_malformedReferenceCount: malformedCount,
          edge4_emptyTitleId: edge4EmptyTitle.id,
          edge5_dueBeforeEffectiveAction: actionItems.find((a) =>
            a.title.startsWith("[EDGE-5]"),
          )?.id,
          edge6_pendingOnWithdrawn: actionItems.filter(
            (a) => a.directiveId === edge6Withdrawn.id && a.status === "PENDING",
          ).length,
          edge7_duplicateReference: duplicateRef,
          edge8_missingDeadlineAction: actionItems.find((a) =>
            a.title.startsWith("[EDGE-8]"),
          )?.id,
          edge9_severityPairingAction: actionItems.find((a) =>
            a.title.startsWith("[EDGE-9]"),
          )?.id,
          edge10_orphanAction: actionItems.find((a) =>
            a.title.startsWith("[EDGE-10]"),
          )?.id,
        },
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
