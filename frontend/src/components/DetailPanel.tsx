import { useQuery } from "@tanstack/react-query";
import {
  fetchActionItemAuditLog,
  fetchDirectiveDetail,
  type ActionItem,
} from "../api/actionItems";
import { FlagBadges } from "./FlagBadges";
import { PriorityPill, StatusPill, formatDueDate } from "./pills";
import { StatusSelect } from "./StatusSelect";

type DetailPanelProps = {
  item: ActionItem;
  onClose: () => void;
};

function formatTs(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function DetailPanel({ item, onClose }: DetailPanelProps) {
  const directiveQuery = useQuery({
    queryKey: ["directive", item.directiveId],
    queryFn: () => fetchDirectiveDetail(item.directiveId),
  });

  const auditQuery = useQuery({
    queryKey: ["action-item-audit", item.id],
    queryFn: () => fetchActionItemAuditLog(item.id),
  });

  const due = formatDueDate(item.dueDate);

  return (
    <aside className="flex h-full w-full max-w-md flex-col border-l border-line bg-panel shadow-lg">
      <div className="flex items-start justify-between gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
            Action item
          </div>
          <h2 className="truncate text-[14px] font-semibold text-ink" title={item.title}>
            {item.title || "Untitled"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded border border-line px-2 py-0.5 text-[11px] text-muted hover:text-ink"
        >
          Close
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <PriorityPill value={item.priority} />
            <StatusPill value={item.status} />
            <span
              className={`font-mono text-[11px] ${due.warn ? "text-flag" : "text-muted"}`}
            >
              Due {due.label}
            </span>
          </div>
          <FlagBadges flags={item.flags} />
          {item.description ? (
            <p className="text-[12px] text-muted">{item.description}</p>
          ) : null}

          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
              Change status
            </div>
            <StatusSelect
              actionItemId={item.id}
              value={item.status}
              confirmResolved
              onUpdated={() => {
                void auditQuery.refetch();
              }}
            />
          </div>
        </section>

        <section>
          <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
            Directive
          </h3>
          {directiveQuery.isLoading ? (
            <p className="text-[12px] text-muted">Loading directive…</p>
          ) : null}
          {directiveQuery.isError ? (
            <p className="text-[12px] text-red-700">
              {directiveQuery.error instanceof Error
                ? directiveQuery.error.message
                : "Failed to load directive"}
            </p>
          ) : null}
          {directiveQuery.data ? (
            <div className="space-y-2 rounded border border-line bg-surface p-2">
              <div className="font-mono text-[11px] text-ink">
                {directiveQuery.data.referenceCode}
              </div>
              <div className="text-[13px] font-medium text-ink">
                {directiveQuery.data.title.trim() || "Untitled directive"}
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-muted">
                <span>{directiveQuery.data.authority.code}</span>
                <span>·</span>
                <span>{directiveQuery.data.status}</span>
                <span>·</span>
                <span>{directiveQuery.data.severity}</span>
                <span>·</span>
                <span>{directiveQuery.data.directiveType}</span>
              </div>
              <FlagBadges flags={directiveQuery.data.flags} />
              <div className="whitespace-pre-wrap text-[12px] leading-relaxed text-ink">
                {directiveQuery.data.summary?.trim() ||
                  "No summary text on this directive."}
              </div>
              {directiveQuery.data.sourceUrl ? (
                <a
                  href={directiveQuery.data.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-[11px] text-accent underline-offset-2 hover:underline"
                >
                  Source link
                </a>
              ) : null}
            </div>
          ) : null}
        </section>

        <section>
          <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
            Audit log
          </h3>
          {auditQuery.isLoading ? (
            <p className="text-[12px] text-muted">Loading history…</p>
          ) : null}
          {auditQuery.isError ? (
            <p className="text-[12px] text-red-700">
              {auditQuery.error instanceof Error
                ? auditQuery.error.message
                : "Failed to load audit log"}
            </p>
          ) : null}
          {auditQuery.data?.length === 0 ? (
            <p className="text-[12px] text-muted">No audit events yet.</p>
          ) : null}
          <ul className="space-y-1.5">
            {auditQuery.data?.map((entry) => (
              <li
                key={entry.id}
                className="rounded border border-line bg-surface px-2 py-1.5 text-[11px]"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-ink">{entry.action}</span>
                  <span className="font-mono text-[10px] text-muted">
                    {formatTs(entry.createdAt)}
                  </span>
                </div>
                <div className="text-ink">
                  {entry.fromValue ?? "—"} → {entry.toValue ?? "—"}
                </div>
                <div className="text-muted">
                  {entry.actor}
                  {entry.note ? ` · ${entry.note}` : ""}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}
