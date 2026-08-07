import {
  ACTION_STATUSES,
  PRIORITIES,
  type ActionStatus,
  type Priority,
} from "../api/actionItems";
import type { TriageFiltersState } from "../hooks/useTriageFilters";

type TriageFiltersProps = {
  filters: TriageFiltersState;
  onChange: <K extends keyof TriageFiltersState>(
    key: K,
    value: TriageFiltersState[K],
  ) => void;
  onReset: () => void;
  activeCount: number;
};

function Chip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium tracking-wide ${
        active
          ? "border-accent bg-accent text-white"
          : "border-line bg-panel text-muted hover:border-accent/40 hover:text-ink"
      }`}
    >
      {label}
    </button>
  );
}

export function TriageFilters({
  filters,
  onChange,
  onReset,
  activeCount,
}: TriageFiltersProps) {
  return (
    <div className="space-y-2 rounded border border-line bg-panel p-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="global-search">
          Search
        </label>
        <input
          id="global-search"
          type="search"
          placeholder="Search title, directive, authority, flags…"
          value={filters.q}
          onChange={(e) => onChange("q", e.target.value)}
          className="min-w-[16rem] flex-1 rounded border border-line bg-surface px-2 py-1 text-[12px] outline-none focus:border-accent"
        />
        <Chip
          active={filters.flaggedOnly}
          label="Flagged only"
          onClick={() => onChange("flaggedOnly", !filters.flaggedOnly)}
        />
        {activeCount > 0 ? (
          <button
            type="button"
            onClick={onReset}
            className="text-[11px] text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            Clear ({activeCount})
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
          Status
        </span>
        <Chip
          active={filters.status === ""}
          label="All"
          onClick={() => onChange("status", "")}
        />
        {ACTION_STATUSES.map((status) => (
          <Chip
            key={status}
            active={filters.status === status}
            label={status.replaceAll("_", " ")}
            onClick={() =>
              onChange(
                "status",
                filters.status === status ? "" : (status as ActionStatus),
              )
            }
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
          Priority
        </span>
        <Chip
          active={filters.priority === ""}
          label="All"
          onClick={() => onChange("priority", "")}
        />
        {PRIORITIES.map((priority) => (
          <Chip
            key={priority}
            active={filters.priority === priority}
            label={priority}
            onClick={() =>
              onChange(
                "priority",
                filters.priority === priority ? "" : (priority as Priority),
              )
            }
          />
        ))}
      </div>
    </div>
  );
}
