"use client";
import {
  createContext,
  useContext,
  useState,
  useRef,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  cases,
  initialEvents,
  initials,
  type Case,
  type EventRow,
} from "./data";
export const paths = [
  [
    "dashboard",
    "Dashboard",
    "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  ],
  ["complaints", "Complaints", "M3 4h18v13H9l-6 4z M7 8h10 M7 12h7"],
  [
    "users",
    "Customers",
    "M16 21v-2a5 5 0 0 0-10 0v2 M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M18 5q6 4 0 8",
  ],
  [
    "agent-actions",
    "Agent actions",
    "M5 7h14v12H5z M12 7V3 M9 12v2 M15 12v2 M2 11v4 M22 11v4",
  ],
  ["activity", "Activity", "M2 12h5l3-8 4 16 3-8h5"],
];
export function Icon({ d }: { d: string }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
type Store = {
  rows: Case[];
  events: EventRow[];
  paused: boolean;
  setPaused: (v: boolean) => void;
  limit: number;
  sensitive: boolean;
  change: (id: string, patch: Partial<Case>, message: string) => void;
  log: (id: string, msg: string) => void;
};
const Context = createContext<Store | null>(null);
export function useDesk() {
  return useContext(Context)!;
}
export function Badge({ value }: { value: string }) {
  const mood = /resolved|verified$|allowed|completed|low|online/i.test(value)
    ? "green"
    : /critical|failed|error|rejected|escalated|denied/i.test(value)
      ? "red"
      : /approval|high|pending|blocked|warning/i.test(value)
        ? "amber"
        : "blue";
  return <span className={"badge " + mood}>{value}</span>;
}
export function Person({ name, sub }: { name: string; sub?: string }) {
  return (
    <span className="person">
      <i
        style={{
          background: ["#dcebf8", "#e1e7ff", "#daf1eb", "#fae9d8"][
            name.length % 4
          ],
        }}
      >
        {initials(name)}
      </i>
      <span>
        {name}
        {sub && <small>{sub}</small>}
      </span>
    </span>
  );
}
export default function Workspace({ children }: { children: ReactNode }) {
  const path = usePathname(),
    [rows, setRows] = useState(cases),
    [events, setEvents] = useState(initialEvents),
    [paused, setPaused] = useState(false),
    [limit, setLimit] = useState(5000),
    [sensitive, setSensitive] = useState(true),
    [dark, setDark] = useState(false),
    [panel, setPanel] = useState(""),
    [q, setQ] = useState(""),
    [mobile, setMobile] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  function open(s: string) {
    setPanel(s);
    dialog.current?.showModal();
  }
  function log(id: string, msg: string) {
    setEvents((old) => [
      {
        id: "EVT-" + (8801 + old.length - initialEvents.length),
        caseId: id,
        type: "User",
        actor: "Maya Shah",
        source: "CRM",
        severity: "Info",
        description: msg,
        time:
          "2026-11-29 17:" +
          String((old.length - initialEvents.length) % 60).padStart(2, "0"),
        metadata: "Local demo",
      },
      ...old,
    ]);
  }
  function change(id: string, patch: Partial<Case>, msg: string) {
    setRows((old) => old.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    log(id, msg);
  }
  return (
    <Context.Provider
      value={{ rows, events, paused, setPaused, limit, sensitive, change, log }}
    >
      <div className={"desk " + (dark ? "dark" : "")}>
        <aside className={"rail " + (mobile ? "open" : "")}>
          <Link className="logo" href="/dashboard">
            pay<span>mate</span>
            <sup>.ai</sup>
          </Link>
          <small>WORKSPACE</small>
          <nav>
            {paths.map(([url, name, d]) => (
              <Link
                key={url}
                aria-current={path === "/" + url ? "page" : undefined}
                onClick={() => setMobile(false)}
                href={"/" + url}
              >
                <Icon d={d} />
                {name}
              </Link>
            ))}
          </nav>
          <div className="railFoot">
            <button onClick={() => open("Settings")}>
              ⚙　Workspace settings
            </button>
            <Person name="Maya Shah" sub="Support manager" />
          </div>
        </aside>
        <div className="work">
          <header>
            <button
              className="hamb"
              aria-label="Toggle navigation"
              onClick={() => setMobile(!mobile)}
            >
              ☰
            </button>
            <span>
              Workspace　/　<b>{paths.find((p) => path === "/" + p[0])?.[1]}</b>
            </span>
            <div className="right">
              <button onClick={() => open("Search workspace")}>
                ⌕　Search
              </button>
              <button
                aria-label="Notifications"
                onClick={() => open("Notifications")}
              >
                <Icon d="M5 17h14l-2-4V9a5 5 0 0 0-10 0v4z M10 20h4" />
              </button>
              <span className="avatar">MS</span>
            </div>
          </header>
          <main>{children}</main>
        </div>
        <dialog ref={dialog} className="popup">
          <div className="between">
            <h2>{panel}</h2>
            <button aria-label="Close" onClick={() => dialog.current?.close()}>
              ×
            </button>
          </div>
          {panel === "Settings" ? (
            <div className="stack">
              <label>
                Automatic refund limit (₹)
                <input
                  type="number"
                  min="0"
                  value={limit}
                  onChange={(e) =>
                    setLimit(Math.max(0, Number(e.target.value)))
                  }
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={sensitive}
                  onChange={(e) => setSensitive(e.target.checked)}
                />{" "}
                Enable sensitive tool simulations
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={dark}
                  onChange={(e) => setDark(e.target.checked)}
                />{" "}
                Dark appearance
              </label>
              <button
                onClick={() => {
                  setRows(cases);
                  setEvents(initialEvents);
                  setPaused(false);
                  setSensitive(true);
                  setLimit(5000);
                  dialog.current?.close();
                }}
              >
                Reset demo workspace
              </button>
            </div>
          ) : panel === "Notifications" ? (
            events.slice(0, 6).map((e) => (
              <p key={e.id}>
                {e.description}
                <small>
                  {e.caseId} · {e.time}
                </small>
              </p>
            ))
          ) : (
            <>
              <input
                autoFocus
                aria-label="Search cases or customers"
                placeholder="Search case, customer or payment…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {rows
                .filter((c) =>
                  [c.id, c.name, c.email, c.tx, c.utr, c.order]
                    .join(" ")
                    .toLowerCase()
                    .includes(q.toLowerCase()),
                )
                .slice(0, 8)
                .map((c) => (
                  <Link
                    className="searchResult"
                    key={c.id}
                    href={"/complaints?case=" + c.id}
                    onClick={() => dialog.current?.close()}
                  >
                    {c.id} · {c.name}
                  </Link>
                ))}
            </>
          )}
        </dialog>
      </div>
    </Context.Provider>
  );
}
