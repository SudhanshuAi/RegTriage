const PRIORITY_CLASS: Record<string, string> = {
  CRITICAL: "bg-red-100 text-red-900 border-red-300",
  HIGH: "bg-orange-100 text-orange-900 border-orange-300",
  MEDIUM: "bg-slate-100 text-slate-800 border-slate-300",
  LOW: "bg-emerald-50 text-emerald-900 border-emerald-200",
};

const STATUS_CLASS: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-900 border-amber-200",
  IN_REVIEW: "bg-sky-50 text-sky-900 border-sky-200",
  RESOLVED: "bg-emerald-50 text-emerald-900 border-emerald-200",
  DISMISSED: "bg-zinc-100 text-zinc-700 border-zinc-300",
  BLOCKED: "bg-rose-50 text-rose-900 border-rose-200",
};

export function PriorityPill({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${PRIORITY_CLASS[value] ?? "bg-slate-50 text-slate-700 border-slate-200"}`}
    >
      {value}
    </span>
  );
}

export function StatusPill({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium tracking-wide ${STATUS_CLASS[value] ?? "bg-slate-50 text-slate-700 border-slate-200"}`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

export function formatDueDate(iso: string | null): {
  label: string;
  warn: boolean;
} {
  if (!iso) return { label: "—", warn: true };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { label: "—", warn: true };
  const label = d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return { label, warn: d < startOfToday };
}
