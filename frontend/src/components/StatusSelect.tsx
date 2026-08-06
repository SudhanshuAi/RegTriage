import { useId, useState } from "react";
import {
  ACTION_STATUSES,
  type ActionStatus,
} from "../api/actionItems";
import { useUpdateActionItemStatus } from "../hooks/useUpdateActionItemStatus";

type StatusSelectProps = {
  actionItemId: string;
  value: string;
  /** When true, choosing RESOLVED requires an explicit confirm step. */
  confirmResolved?: boolean;
  compact?: boolean;
  onUpdated?: () => void;
};

export function StatusSelect({
  actionItemId,
  value,
  confirmResolved = false,
  compact = false,
  onUpdated,
}: StatusSelectProps) {
  const mutation = useUpdateActionItemStatus();
  const [pendingResolved, setPendingResolved] = useState<ActionStatus | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const confirmId = useId();

  async function applyStatus(next: ActionStatus) {
    if (next === value) return;
    setError(null);
    try {
      await mutation.mutateAsync({
        id: actionItemId,
        status: next,
        note:
          next === "RESOLVED"
            ? "Resolved via RegTriage UI"
            : `Status set to ${next} via RegTriage UI`,
      });
      setPendingResolved(null);
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
      setPendingResolved(null);
    }
  }

  function onChange(next: string) {
    const status = next as ActionStatus;
    if (confirmResolved && status === "RESOLVED" && value !== "RESOLVED") {
      setPendingResolved(status);
      setError(null);
      return;
    }
    void applyStatus(status);
  }

  return (
    <div
      className={compact ? "relative" : "space-y-1"}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <select
        aria-label="Action item status"
        disabled={mutation.isPending}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`rounded border border-line bg-panel text-[11px] text-ink outline-none focus:border-accent ${
          compact ? "max-w-[7.5rem] px-1 py-0.5" : "w-full px-2 py-1.5"
        } ${mutation.isPending ? "opacity-60" : ""}`}
      >
        {ACTION_STATUSES.map((status) => (
          <option key={status} value={status}>
            {status.replaceAll("_", " ")}
          </option>
        ))}
      </select>

      {pendingResolved ? (
        <div
          id={confirmId}
          className="mt-1 rounded border border-warn-border bg-warn-bg p-2 text-[11px] text-ink"
          role="alertdialog"
          aria-labelledby={`${confirmId}-label`}
        >
          <p id={`${confirmId}-label`} className="font-medium">
            Mark this action as RESOLVED?
          </p>
          <p className="mt-0.5 text-muted">
            This writes an audit log entry and should mean remediation is
            complete.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="rounded bg-accent px-2 py-1 text-[11px] font-medium text-white"
              onClick={() => void applyStatus("RESOLVED")}
            >
              Confirm resolve
            </button>
            <button
              type="button"
              className="rounded border border-line bg-panel px-2 py-1 text-[11px]"
              onClick={() => setPendingResolved(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mt-1 text-[10px] text-red-700" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}
