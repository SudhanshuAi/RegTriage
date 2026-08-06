export type AuthoritySummary = {
  id: string;
  code: string;
  name: string;
  region: string;
};

export type DirectiveSummary = {
  id: string;
  referenceCode: string;
  title: string;
  status: string;
  severity: string;
  effectiveDate: string | null;
  authority: AuthoritySummary;
};

export type ActionItem = {
  id: string;
  directiveId: string;
  title: string;
  description: string | null;
  status: string;
  assignee: string | null;
  dueDate: string | null;
  priority: string;
  createdAt: string;
  updatedAt: string;
  directive: DirectiveSummary;
  flags: string[];
};

export type PaginatedActionItems = {
  data: ActionItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

export type AuditLogEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actionItemId: string | null;
  directiveId: string | null;
  fromValue: string | null;
  toValue: string | null;
  actor: string;
  note: string | null;
  createdAt: string;
};

export type DirectiveDetail = {
  id: string;
  referenceCode: string;
  title: string;
  summary: string | null;
  status: string;
  severity: string;
  directiveType: string;
  effectiveDate: string | null;
  publishedAt: string | null;
  sourceUrl: string | null;
  authority: AuthoritySummary & {
    website?: string | null;
  };
  flags: string[];
  actionItems: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    flags: string[];
  }>;
};

export type PatchStatusResponse = {
  data: ActionItem;
  audit: {
    id: string;
    old_status: string | null;
    new_status: string | null;
    changed_at: string;
    actor: string;
    note: string | null;
    action: string;
  };
};

export const ACTION_STATUSES = [
  "PENDING",
  "IN_REVIEW",
  "RESOLVED",
  "DISMISSED",
  "BLOCKED",
] as const;

export const PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;

export type ActionStatus = (typeof ACTION_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export type ActionItemListParams = {
  pageSize?: number;
  status?: string[];
  priority?: string;
  flagged?: boolean;
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "";

function buildQuery(params: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") q.set(key, value);
  }
  return q.toString();
}

export async function fetchActionItems(
  params: ActionItemListParams = {},
): Promise<PaginatedActionItems> {
  const qs = buildQuery({
    page: "1",
    pageSize: String(params.pageSize ?? 100),
    status: params.status?.length ? params.status.join(",") : undefined,
    priority: params.priority,
    flagged:
      params.flagged === undefined ? undefined : params.flagged ? "true" : "false",
  });
  const res = await fetch(`${API_BASE}/api/action-items?${qs}`);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to load action items (${res.status}): ${body}`);
  }
  return res.json() as Promise<PaginatedActionItems>;
}

export async function patchActionItemStatus(
  id: string,
  status: ActionStatus,
  options?: { actor?: string; note?: string },
): Promise<PatchStatusResponse> {
  const res = await fetch(`${API_BASE}/api/action-items/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      status,
      actor: options?.actor ?? "officer",
      note: options?.note,
    }),
  });
  if (!res.ok) {
    let message = `Status update failed (${res.status})`;
    try {
      const err = (await res.json()) as {
        error?: string;
        details?: { fieldErrors?: Record<string, string[]> };
      };
      const field = err.details?.fieldErrors?.status?.[0];
      message = field ?? err.error ?? message;
    } catch {
      /* keep default */
    }
    throw new Error(message);
  }
  return res.json() as Promise<PatchStatusResponse>;
}

export async function fetchActionItemAuditLog(
  id: string,
  limit = 50,
): Promise<AuditLogEntry[]> {
  const res = await fetch(
    `${API_BASE}/api/action-items/${id}/audit-log?limit=${limit}`,
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to load audit log (${res.status}): ${body}`);
  }
  const json = (await res.json()) as { data: AuditLogEntry[] };
  return json.data;
}

export async function fetchDirectiveDetail(
  id: string,
): Promise<DirectiveDetail> {
  const res = await fetch(`${API_BASE}/api/directives/${id}`);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to load directive (${res.status}): ${body}`);
  }
  const json = (await res.json()) as { data: DirectiveDetail };
  return json.data;
}
