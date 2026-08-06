/** Human-readable reasons for computed quality flags (tooltip copy). */
export const FLAG_REASONS: Record<string, string> = {
  MISSING_EFFECTIVE_DATE:
    "Directive is ACTIVE/SUPERSEDED but has no effective date.",
  INVALID_STATUS:
    "Directive status is not a valid DirectiveStatus value (legacy/corrupt).",
  MALFORMED_REFERENCE:
    "Reference code does not match AUTHORITY-YEAR-TOKEN pattern.",
  EMPTY_TITLE: "Title is empty or whitespace-only.",
  DUE_BEFORE_EFFECTIVE:
    "Action due date is earlier than the parent directive effective date.",
  CONFLICTING_STATUS:
    "Open action remains on a WITHDRAWN or SUPERSEDED directive.",
  DUPLICATE_REFERENCE:
    "Another directive shares the same reference code.",
  MISSING_DEADLINE:
    "HIGH/CRITICAL action has no due date and is still open.",
  INVALID_SEVERITY_PAIRING:
    "Action priority and directive severity differ by 2+ rank levels.",
  ORPHAN_ACTION:
    "Non-dismissed action is attached to a DRAFT directive.",
};

export function flagReason(flag: string): string {
  return FLAG_REASONS[flag] ?? `Data quality issue: ${flag}`;
}
