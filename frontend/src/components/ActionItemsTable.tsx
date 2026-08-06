import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type FilterFn,
} from "@tanstack/react-table";
import { useMemo } from "react";
import type { ActionItem } from "../api/actionItems";
import type { TriageFiltersState } from "../hooks/useTriageFilters";
import { FlagBadges } from "./FlagBadges";
import { PriorityPill, formatDueDate } from "./pills";
import { StatusSelect } from "./StatusSelect";

const globalFilterFn: FilterFn<ActionItem> = (row, _columnId, filterValue) => {
  const q = String(filterValue ?? "")
    .trim()
    .toLowerCase();
  if (!q) return true;
  const item = row.original;
  const haystack = [
    item.title,
    item.assignee ?? "",
    item.status,
    item.priority,
    item.directive.title,
    item.directive.referenceCode,
    item.directive.authority.code,
    item.directive.authority.name,
    item.flags.join(" "),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
};

type ActionItemsTableProps = {
  data: ActionItem[];
  filters: TriageFiltersState;
  onFilterChange: <K extends keyof TriageFiltersState>(
    key: K,
    value: TriageFiltersState[K],
  ) => void;
  selectedId: string | null;
  onSelect: (item: ActionItem) => void;
};

function ColumnFilterInput({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      className="mt-1 w-full rounded border border-line bg-surface px-1 py-0.5 text-[10px] font-normal normal-case tracking-normal text-ink outline-none focus:border-accent"
    />
  );
}

export function ActionItemsTable({
  data,
  filters,
  onFilterChange,
  selectedId,
  onSelect,
}: ActionItemsTableProps) {
  const columnFilters = useMemo<ColumnFiltersState>(
    () => [
      ...(filters.title ? [{ id: "title", value: filters.title }] : []),
      ...(filters.directive
        ? [{ id: "directive", value: filters.directive }]
        : []),
      ...(filters.authority
        ? [{ id: "authority", value: filters.authority }]
        : []),
    ],
    [filters.title, filters.directive, filters.authority],
  );

  const columns = useMemo<ColumnDef<ActionItem>[]>(
    () => [
      {
        id: "flags",
        header: "Flags",
        accessorFn: (row) => row.flags.join(","),
        cell: ({ row }) => <FlagBadges flags={row.original.flags} />,
        size: 150,
        enableColumnFilter: false,
      },
      {
        accessorKey: "title",
        header: ({ column }) => (
          <div>
            Title
            <ColumnFilterInput
              value={(column.getFilterValue() as string) ?? filters.title}
              placeholder="Filter title"
              onChange={(v) => {
                column.setFilterValue(v);
                onFilterChange("title", v);
              }}
            />
          </div>
        ),
        filterFn: "includesString",
        cell: ({ row }) => (
          <div className="min-w-0">
            <div
              className="truncate font-medium text-ink"
              title={row.original.title}
            >
              {row.original.title || "—"}
            </div>
            {row.original.assignee ? (
              <div className="truncate text-[11px] text-muted">
                {row.original.assignee}
              </div>
            ) : null}
          </div>
        ),
        size: 240,
      },
      {
        id: "directive",
        header: ({ column }) => (
          <div>
            Directive
            <ColumnFilterInput
              value={(column.getFilterValue() as string) ?? filters.directive}
              placeholder="Filter ref/title"
              onChange={(v) => {
                column.setFilterValue(v);
                onFilterChange("directive", v);
              }}
            />
          </div>
        ),
        accessorFn: (row) =>
          `${row.directive.referenceCode} ${row.directive.title}`,
        filterFn: "includesString",
        cell: ({ row }) => {
          const d = row.original.directive;
          return (
            <div className="min-w-0">
              <div
                className="truncate font-mono text-[11px] text-ink"
                title={d.referenceCode}
              >
                {d.referenceCode.trim() || "—"}
              </div>
              <div className="truncate text-[11px] text-muted" title={d.title}>
                {d.title.trim() || "Untitled directive"}
              </div>
            </div>
          );
        },
        size: 200,
      },
      {
        id: "authority",
        header: ({ column }) => (
          <div>
            Authority
            <ColumnFilterInput
              value={(column.getFilterValue() as string) ?? filters.authority}
              placeholder="Code"
              onChange={(v) => {
                column.setFilterValue(v);
                onFilterChange("authority", v);
              }}
            />
          </div>
        ),
        accessorFn: (row) =>
          `${row.directive.authority.code} ${row.directive.authority.region}`,
        filterFn: "includesString",
        cell: ({ row }) => {
          const a = row.original.directive.authority;
          return (
            <div>
              <div className="font-semibold tracking-wide">{a.code}</div>
              <div className="text-[10px] uppercase text-muted">{a.region}</div>
            </div>
          );
        },
        size: 88,
      },
      {
        accessorKey: "status",
        header: "Status",
        enableColumnFilter: false,
        cell: ({ row }) => (
          <StatusSelect
            actionItemId={row.original.id}
            value={row.original.status}
            confirmResolved
            compact
          />
        ),
        size: 120,
      },
      {
        accessorKey: "priority",
        header: "Priority",
        enableColumnFilter: false,
        cell: ({ getValue }) => <PriorityPill value={String(getValue())} />,
        size: 88,
      },
      {
        accessorKey: "dueDate",
        header: "Due",
        enableColumnFilter: false,
        cell: ({ getValue }) => {
          const { label, warn } = formatDueDate(
            (getValue() as string | null) ?? null,
          );
          return (
            <span
              className={
                warn
                  ? "font-mono text-[11px] text-flag"
                  : "font-mono text-[11px] text-ink"
              }
            >
              {label}
            </span>
          );
        },
        size: 96,
      },
    ],
    [filters.authority, filters.directive, filters.title, onFilterChange],
  );

  const table = useReactTable({
    data,
    columns,
    state: {
      globalFilter: filters.q,
      columnFilters,
    },
    globalFilterFn,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getRowId: (row) => row.id,
  });

  const rows = table.getRowModel().rows;

  return (
    <div className="overflow-auto rounded border border-line bg-panel shadow-sm">
      <table className="w-full border-collapse text-left">
        <thead className="sticky top-0 z-10 bg-panel">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id} className="border-b border-line">
              {headerGroup.headers.map((header) => (
                <th
                  key={header.id}
                  style={{ width: header.getSize() }}
                  className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted"
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.map((row) => {
            const flagged = row.original.flags.length > 0;
            const selected = row.original.id === selectedId;
            return (
              <tr
                key={row.id}
                tabIndex={0}
                onClick={() => onSelect(row.original)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(row.original);
                  }
                }}
                className={`cursor-pointer border-b border-line/80 ${
                  selected
                    ? "bg-accent/10 ring-1 ring-inset ring-accent/30"
                    : flagged
                      ? "bg-warn-bg/80 outline outline-1 -outline-offset-1 outline-warn-border/60"
                      : "bg-panel hover:bg-surface/80"
                }`}
              >
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    style={{ width: cell.column.getSize() }}
                    className="px-2 py-1 align-middle"
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 ? (
        <div className="px-3 py-8 text-center text-muted">
          No action items match the current filters.
        </div>
      ) : null}
    </div>
  );
}
