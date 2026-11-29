"use client";

import { useCallback, useEffect, useState } from "react";

export type Complaint = {
  id: string;
  user_id: string;
  category: string;
  issue: string;
  merchant: string;
  amount: number | string;
  priority: string;
  status: string;
  owner: string;
  notes: string;
  created_at: string;
  updated_at: string;
  resolution: string;
  resolution_minutes: number | string;
  name: string;
  email: string;
  transaction_id: string | null;
  utr: string | null;
  order_id: string | null;
  gateway: string | null;
  method: string | null;
  payment_status: string | null;
  order_status: string | null;
  refund_status: string | null;
  actions?: ActionRecord[];
  activity?: ActivityRecord[];
};

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  phone: string;
  verified: boolean;
  complaints: number;
  transactions: number;
  open_complaints: number;
  spending: number | string;
  refunds: number | string;
  last_activity: string | null;
  cases?: Complaint[];
};

export type ActionRecord = {
  id: string;
  complaint_id: string;
  tool: string;
  category: string;
  target: string;
  risk: string;
  policy: string;
  status: string;
  duration: string;
  created_at: string;
};

export type ActivityRecord = {
  id: string;
  complaint_id: string | null;
  type: string;
  actor: string;
  description: string;
  source: string;
  severity: string;
  metadata: string;
  created_at: string;
};

export type DashboardData = {
  metrics: {
    total_complaints: number;
    pending_approvals: number;
    ai_resolution_percent: number | string;
    avg_resolution_minutes: number | string | null;
  };
  categories: {
    category: string;
    total: number;
    ai_resolved: number;
    pending: number;
    escalated: number;
  }[];
  trends: { date: string; received: number; resolved_from_cohort: number }[];
  approvals: {
    id: string;
    name: string;
    amount: number | string;
    priority: string;
    issue: string;
    merchant: string;
  }[];
};

type Page<T> = { data: T[]; page: number; limit: number; total: number };

export function stamp(value: string | null | undefined) {
  if (!value) return { date: "—", label: "—" };
  const date = new Date(value);
  if (Number.isNaN(date.getTime()))
    return { date: value.slice(0, 10), label: value };
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const day = `${get("year")}-${get("month")}-${get("day")}`;
  return { date: day, label: `${day} ${get("hour")}:${get("minute")}` };
}

function aborted(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}

async function read<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal, cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error || "Request failed");
  return body as T;
}

export async function listAll<T>(resource: string, signal?: AbortSignal) {
  const first = await read<Page<T>>(`/api/${resource}?limit=100&page=1`, signal);
  const rows = [...first.data];
  const pages = Math.ceil(first.total / Math.max(first.limit, 1));
  for (let page = 2; page <= pages; page += 1) {
    const next = await read<Page<T>>(
      `/api/${resource}?limit=100&page=${page}`,
      signal,
    );
    rows.push(...next.data);
  }
  return rows;
}

export function record<T>(path: string, signal?: AbortSignal) {
  return read<{ data: T }>(path, signal).then((body) => body.data);
}

export function saveComplaint(id: string, patch: Record<string, string>) {
  return fetch("/api/complaints/" + encodeURIComponent(id), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  }).then(async (res) => {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(body.error || "Could not save the complaint");
  });
}

export function useList<T>(resource: string, pollMs = 0) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    const ctrl = new AbortController();
    let ignore = false;
    listAll<T>(resource, ctrl.signal)
      .then((data) => {
        if (ignore) return;
        setRows(data);
        setError("");
      })
      .catch((error: unknown) => {
        if (ignore || aborted(error)) return;
        setError(error instanceof Error ? error.message : "Request failed");
      });
    return () => {
      ignore = true;
      ctrl.abort();
    };
  }, [resource, nonce]);
  useEffect(() => {
    if (!pollMs) return;
    const id = setInterval(() => setNonce((n) => n + 1), pollMs);
    return () => clearInterval(id);
  }, [pollMs]);
  return { rows, error, loading: rows === null && !error, reload };
}

export function useDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    const ctrl = new AbortController();
    let ignore = false;
    read<{ data: DashboardData }>("/api/dashboard", ctrl.signal)
      .then((body) => {
        if (ignore) return;
        setData(body.data);
        setError("");
      })
      .catch((error: unknown) => {
        if (ignore || aborted(error)) return;
        setError(error instanceof Error ? error.message : "Request failed");
      });
    return () => {
      ignore = true;
      ctrl.abort();
    };
  }, [nonce]);
  return { data, error, loading: !data && !error, reload };
}

export async function searchComplaints(q: string, signal?: AbortSignal) {
  const query = q.trim() ? "&q=" + encodeURIComponent(q.trim()) : "";
  const body = await read<Page<Complaint>>(
    `/api/complaints?limit=8${query}`,
    signal,
  );
  return body.data;
}

export async function recentActivity(signal?: AbortSignal) {
  const body = await read<Page<ActivityRecord>>(
    "/api/activity?limit=6",
    signal,
  );
  return body.data;
}
