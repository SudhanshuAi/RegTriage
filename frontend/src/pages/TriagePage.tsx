import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { fetchActionItems, type ActionItem } from "../api/actionItems";
import { ActionItemsTable } from "../components/ActionItemsTable";
import { DetailPanel } from "../components/DetailPanel";
import { TriageFilters } from "../components/TriageFilters";
import { useTriageFilters } from "../hooks/useTriageFilters";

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

  const selectedItem: ActionItem | null = useMemo(() => {
    if (!selectedId || !query.data) return null;
    return query.data.data.find((row) => row.id === selectedId) ?? null;
  }, [query.data, selectedId]);

  const flaggedCount =
    query.data?.data.filter((row) => row.flags.length > 0).length ?? 0;

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-panel px-3 py-2">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[15px] font-semibold tracking-tight text-accent">
            RegTriage
          </h1>
          <span className="text-[11px] text-muted">
            Action item triage
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted">
          {query.isSuccess ? (
            <>
              <span>
                {query.data.pagination.total} matched
                {query.data.data.length < query.data.pagination.total
                  ? ` · loaded ${query.data.data.length}`
                  : null}
              </span>
              <span
                className={
                  flaggedCount > 0
                    ? "rounded border border-warn-border bg-warn-bg px-1.5 py-0.5 font-medium text-flag"
                    : undefined
                }
              >
                {flaggedCount} flagged in view
              </span>
            </>
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 space-y-2 overflow-auto p-3">
          <TriageFilters
            filters={filters}
            onChange={setFilter}
            onReset={reset}
            activeCount={activeCount}
          />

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
            <ActionItemsTable
              data={query.data.data}
              filters={filters}
              onFilterChange={setFilter}
              selectedId={selectedId}
              onSelect={(item) => setSelectedId(item.id)}
            />
          ) : null}
        </main>

        {selectedItem ? (
          <div className="hidden w-full max-w-md shrink-0 md:block">
            <DetailPanel
              item={selectedItem}
              onClose={() => setSelectedId(null)}
            />
          </div>
        ) : null}
      </div>

      {/* Mobile/fallback drawer when panel would be cramped */}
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
