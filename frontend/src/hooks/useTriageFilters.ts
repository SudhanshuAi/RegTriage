import { useCallback, useEffect, useMemo, useState } from "react";
import type { ActionStatus, Priority } from "../api/actionItems";

export type TriageFiltersState = {
  q: string;
  status: ActionStatus | "";
  priority: Priority | "";
  flaggedOnly: boolean;
  title: string;
  directive: string;
  authority: string;
};

const DEFAULTS: TriageFiltersState = {
  q: "",
  status: "",
  priority: "",
  flaggedOnly: false,
  title: "",
  directive: "",
  authority: "",
};

function readFromUrl(): TriageFiltersState {
  const sp = new URLSearchParams(window.location.search);
  const status = sp.get("status") ?? "";
  const priority = sp.get("priority") ?? "";
  return {
    q: sp.get("q") ?? "",
    status: (status as ActionStatus | "") || "",
    priority: (priority as Priority | "") || "",
    flaggedOnly: sp.get("flagged") === "1" || sp.get("flagged") === "true",
    title: sp.get("title") ?? "",
    directive: sp.get("directive") ?? "",
    authority: sp.get("authority") ?? "",
  };
}

function writeToUrl(state: TriageFiltersState) {
  const sp = new URLSearchParams();
  if (state.q) sp.set("q", state.q);
  if (state.status) sp.set("status", state.status);
  if (state.priority) sp.set("priority", state.priority);
  if (state.flaggedOnly) sp.set("flagged", "1");
  if (state.title) sp.set("title", state.title);
  if (state.directive) sp.set("directive", state.directive);
  if (state.authority) sp.set("authority", state.authority);
  const next = sp.toString();
  const url = next ? `${window.location.pathname}?${next}` : window.location.pathname;
  window.history.replaceState(null, "", url);
}

export function useTriageFilters() {
  const [filters, setFilters] = useState<TriageFiltersState>(() => readFromUrl());

  useEffect(() => {
    writeToUrl(filters);
  }, [filters]);

  const setFilter = useCallback(
    <K extends keyof TriageFiltersState>(key: K, value: TriageFiltersState[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const reset = useCallback(() => setFilters(DEFAULTS), []);

  const activeCount = useMemo(() => {
    let n = 0;
    if (filters.q) n += 1;
    if (filters.status) n += 1;
    if (filters.priority) n += 1;
    if (filters.flaggedOnly) n += 1;
    if (filters.title) n += 1;
    if (filters.directive) n += 1;
    if (filters.authority) n += 1;
    return n;
  }, [filters]);

  return { filters, setFilter, setFilters, reset, activeCount };
}
