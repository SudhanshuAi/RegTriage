import {
  ActionItemStatus,
  DirectiveStatus,
  type ActionItem,
  type ComplianceDirective,
} from "@prisma/client";

/** Stable flag codes attached to API responses (never mutate source rows). */
export const QualityFlag = {
  MISSING_EFFECTIVE_DATE: "MISSING_EFFECTIVE_DATE",
  INVALID_STATUS: "INVALID_STATUS",
  MALFORMED_REFERENCE: "MALFORMED_REFERENCE",
  EMPTY_TITLE: "EMPTY_TITLE",
  DUE_BEFORE_EFFECTIVE: "DUE_BEFORE_EFFECTIVE",
  CONFLICTING_STATUS: "CONFLICTING_STATUS",
  DUPLICATE_REFERENCE: "DUPLICATE_REFERENCE",
  MISSING_DEADLINE: "MISSING_DEADLINE",
  INVALID_SEVERITY_PAIRING: "INVALID_SEVERITY_PAIRING",
  ORPHAN_ACTION: "ORPHAN_ACTION",
} as const;

export type QualityFlagCode = (typeof QualityFlag)[keyof typeof QualityFlag];

/** Canonical reference pattern for clean directive codes (see seed / plan). */
export const CLEAN_REFERENCE_CODE = /^[A-Z]{2,10}-\d{4}-[\w.-]+$/;

const VALID_DIRECTIVE_STATUSES = new Set<string>(Object.values(DirectiveStatus));

const TERMINAL_ACTION_STATUSES = new Set<ActionItemStatus>([
  ActionItemStatus.RESOLVED,
  ActionItemStatus.DISMISSED,
]);

const SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 3,
  HIGH: 2,
  MEDIUM: 1,
  LOW: 0,
};

function severityRank(value: unknown): number | null {
  try {
    const key = safeTrim(value);
    if (!(key in SEVERITY_RANK)) return null;
    return SEVERITY_RANK[key]!;
  } catch {
    return null;
  }
}

export type DirectiveLike = Pick<
  ComplianceDirective,
  "id" | "referenceCode" | "title" | "summary" | "status" | "effectiveDate" | "severity"
>;

export type ActionItemLike = Pick<
  ActionItem,
  "id" | "title" | "status" | "dueDate" | "priority" | "directiveId"
>;

export type ParentDirectiveLike = Pick<
  ComplianceDirective,
  "id" | "status" | "effectiveDate" | "severity" | "referenceCode" | "title"
>;

export type FlagScanContext = {
  /** referenceCode values that appear on more than one directive row */
  duplicateReferenceCodes: Set<string>;
};

function safeTrim(value: unknown): string {
  try {
    if (value === null || value === undefined) return "";
    return String(value).trim();
  } catch {
    return "";
  }
}

function asDate(value: unknown): Date | null {
  try {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }
    const d = new Date(value as string | number);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/**
 * Scan a compliance directive for data-quality issues.
 * Defensive: never throws; malformed fields become flags, not crashes.
 */
export function scanDirective(
  directive: DirectiveLike,
  ctx: FlagScanContext,
): QualityFlagCode[] {
  const flags: QualityFlagCode[] = [];

  try {
    const status = safeTrim(directive.status);

    // ACTIVE / SUPERSEDED without an effective date
    if (
      (status === DirectiveStatus.ACTIVE || status === DirectiveStatus.SUPERSEDED) &&
      directive.effectiveDate == null
    ) {
      flags.push(QualityFlag.MISSING_EFFECTIVE_DATE);
    }

    // Status is not a valid DirectiveStatus enum label
    if (!status || !VALID_DIRECTIVE_STATUSES.has(status)) {
      flags.push(QualityFlag.INVALID_STATUS);
    }

    // Malformed / inconsistent referenceCode
    const ref = (() => {
      try {
        return String(directive.referenceCode ?? "");
      } catch {
        return "";
      }
    })();
    if (!CLEAN_REFERENCE_CODE.test(ref.trim())) {
      flags.push(QualityFlag.MALFORMED_REFERENCE);
    }

    // Empty or whitespace-only title
    if (safeTrim(directive.title).length === 0) {
      flags.push(QualityFlag.EMPTY_TITLE);
    }

    // Duplicate-looking directive codes
    const refKey = ref.trim();
    if (refKey && ctx.duplicateReferenceCodes.has(refKey)) {
      flags.push(QualityFlag.DUPLICATE_REFERENCE);
    }
  } catch {
    // Swallow unexpected parse errors — surface nothing rather than 500.
  }

  return uniqueFlags(flags);
}

/**
 * Scan an action item in the context of its parent directive.
 */
export function scanActionItem(
  action: ActionItemLike,
  parent: ParentDirectiveLike | null | undefined,
): QualityFlagCode[] {
  const flags: QualityFlagCode[] = [];

  try {
    if (safeTrim(action.title).length === 0) {
      flags.push(QualityFlag.EMPTY_TITLE);
    }

    const due = asDate(action.dueDate);
    const isTerminal = TERMINAL_ACTION_STATUSES.has(action.status);
    const priority = safeTrim(action.priority);

    // # AI-MISTAKE:
    // An early pass treated DUE_BEFORE_EFFECTIVE as a stand-in for MISSING_DEADLINE and
    // shipped without INVALID_SEVERITY_PAIRING or ORPHAN_ACTION. Those are different
    // anomalies — due-before-effective ≠ missing deadline. Fix: keep DUE_BEFORE_EFFECTIVE
    // as an additional flag, and implement the three detectors that were skipped (with
    // matching seed rows tagged [EDGE-8]/[EDGE-9]/[EDGE-10]).
    // HIGH/CRITICAL priority with no dueDate and non-terminal status
    if (
      (priority === "CRITICAL" || priority === "HIGH") &&
      due == null &&
      !isTerminal
    ) {
      flags.push(QualityFlag.MISSING_DEADLINE);
    }

    if (!parent) {
      return uniqueFlags(flags);
    }

    const parentStatus = safeTrim(parent.status);
    const effective = asDate(parent.effectiveDate);

    // Due date earlier than parent effective date
    if (due && effective && due.getTime() < effective.getTime()) {
      flags.push(QualityFlag.DUE_BEFORE_EFFECTIVE);
    }

    // Open work on a WITHDRAWN or SUPERSEDED directive
    if (
      (parentStatus === DirectiveStatus.WITHDRAWN ||
        parentStatus === DirectiveStatus.SUPERSEDED) &&
      !isTerminal &&
      (action.status === ActionItemStatus.PENDING ||
        action.status === ActionItemStatus.IN_REVIEW ||
        action.status === ActionItemStatus.BLOCKED)
    ) {
      flags.push(QualityFlag.CONFLICTING_STATUS);
    }

    // Severity rank delta ≥ 2 between directive and action
    const parentRank = severityRank(parent.severity);
    const actionRank = severityRank(action.priority);
    if (
      parentRank !== null &&
      actionRank !== null &&
      Math.abs(parentRank - actionRank) >= 2
    ) {
      flags.push(QualityFlag.INVALID_SEVERITY_PAIRING);
    }

    // Action on a DRAFT directive that is not DISMISSED
    if (
      parentStatus === DirectiveStatus.DRAFT &&
      action.status !== ActionItemStatus.DISMISSED
    ) {
      flags.push(QualityFlag.ORPHAN_ACTION);
    }
  } catch {
    // never crash
  }

  return uniqueFlags(flags);
}

function uniqueFlags(flags: QualityFlagCode[]): QualityFlagCode[] {
  return [...new Set(flags)];
}

export function buildDuplicateReferenceSet(
  rows: Array<{ referenceCode: string }>,
): Set<string> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = safeTrim(row.referenceCode);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const dupes = new Set<string>();
  for (const [key, n] of counts) {
    if (n > 1) dupes.add(key);
  }
  return dupes;
}

export function withFlags<T extends object>(
  entity: T,
  flags: QualityFlagCode[],
): T & { flags: QualityFlagCode[] } {
  return { ...entity, flags };
}

/**
 * Flags shown on triage rows: action-level issues plus parent directive issues
 * (so EDGE-1–4 surface on the action table, not only in the detail panel).
 */
export function flagsForActionItemRow(
  action: ActionItemLike,
  parent: ParentDirectiveLike | null | undefined,
  ctx: FlagScanContext,
): QualityFlagCode[] {
  const actionFlags = scanActionItem(action, parent);
  if (!parent) return actionFlags;

  const directiveFlags = scanDirective(
    {
      id: parent.id,
      referenceCode: parent.referenceCode,
      title: parent.title,
      summary: null,
      status: parent.status,
      effectiveDate: parent.effectiveDate,
      severity: parent.severity,
    },
    ctx,
  );

  return uniqueFlags([...actionFlags, ...directiveFlags]);
}
