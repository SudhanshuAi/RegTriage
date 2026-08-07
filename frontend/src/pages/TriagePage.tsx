import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { fetchActionItems, type ActionItem } from "../api/actionItems";
import { ActionItemsTable } from "../components/ActionItemsTable";
import { DetailPanel } from "../components/DetailPanel";
import { TriageFilters } from "../components/TriageFilters";
import { useTriageFilters } from "../hooks/useTriageFilters";

function sortFlaggedFirst(rows: ActionItem[]): ActionItem[] {
  return [...rows].sort((a, b) => {
    const af = a.flags.length > 0 ? 1 : 0;
    const bf = b.flags.length > 0 ? 1 : 0;
    if (af !== bf) return bf - af;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function TriagePage() {
  const { filters, setFilter, reset, activeCount } = useTriageFilters();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: [
      "action-items",
      {
        pageSize: 100,
        status: filters.status || null,
        priority: filters.priority || null,
        flagged: filters.flaggedOnly || null,
      },
    ],
    queryFn: () =>
      fetchActionItems({
        pageSize: 100,
        status: filters.status ? [filters.status] : undefined,
        priority: filters.priority || undefined,
        flagged: filters.flaggedOnly ? true : undefined,
      }),
  });

  const tableRows = useMemo(() => {
    const raw = query.data?.data ?? [];
    // Defense in depth: never show clean rows when Flagged only is on
    // (even if a stale API response slips through).
    const scoped = filters.flaggedOnly
      ? raw.filter((row) => row.flags.length > 0)
      : raw;
    return sortFlaggedFirst(scoped);
  }, [query.data?.data, filters.flaggedOnly]);

  const selectedItem: ActionItem | null = useMemo(() => {
    if (!selectedId) return null;
    return tableRows.find((row) => row.id === selectedId) ?? null;
  }, [tableRows, selectedId]);

  const flaggedInView = tableRows.filter((row) => row.flags.length > 0).length;
  const apiTotal = query.data?.pagination.total ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-panel px-3 py-2">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[15px] font-semibold tracking-tight text-accent">
            RegTriage
          </h1>
          <span className="text-[11px] text-muted">Action item triage</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted">
          {query.isSuccess ? (
            <>
              <span>
                Showing {tableRows.length}
                {!filters.flaggedOnly && apiTotal !== tableRows.length
                  ? ` of ${apiTotal}`
                  : null}
              </span>
              <span
                className={
                  flaggedInView > 0
                    ? "rounded border border-warn-border bg-warn-bg px-1.5 py-0.5 font-medium text-flag"
                    : undefined
                }
              >
                {flaggedInView} flagged
              </span>
            </>
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3">
          <div className="shrink-0">
            <TriageFilters
              filters={filters}
              onChange={setFilter}
              onReset={reset}
              activeCount={activeCount}
            />
          </div>

          {query.isLoading ? (
            <div className="rounded border border-line bg-panel px-3 py-6 text-muted">
              Loading action items…
            </div>
          ) : null}

          {query.isError ? (
            <div className="rounded border border-red-300 bg-red-50 px-3 py-3 text-red-900">
              <div className="font-medium">Could not load action items</div>
              <div className="mt-1 text-[12px]">
                {query.error instanceof Error
                  ? query.error.message
                  : "Unknown error"}
              </div>
            </div>
          ) : null}

          {query.isSuccess ? (
            <div className="min-h-0 flex-1">
              <ActionItemsTable
                data={tableRows}
                filters={filters}
                onFilterChange={setFilter}
                selectedId={selectedId}
                onSelect={(item) => setSelectedId(item.id)}
              />
            </div>
          ) : null}
        </main>

        {selectedItem ? (
          <div className="hidden h-full w-full max-w-md shrink-0 md:block">
            <DetailPanel
              item={selectedItem}
              onClose={() => setSelectedId(null)}
            />
          </div>
        ) : null}
      </div>

      {selectedItem ? (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <button
            type="button"
            className="flex-1 bg-ink/30"
            aria-label="Close detail panel"
            onClick={() => setSelectedId(null)}
          />
          <div className="h-full w-[min(100%,24rem)]">
            <DetailPanel
              item={selectedItem}
              onClose={() => setSelectedId(null)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
