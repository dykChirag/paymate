"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import {dismissBackdrop} from "./presentation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { initials } from "./data";
import {
  recentActivity,
  searchComplaints,
  stamp,
  type ActivityRecord,
  type Complaint,
} from "./remote";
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
  [
    "policy-lab",
    "Policy lab",
    "M12 3l8 4v6c0 5-3.5 7.5-8 8-4.5-.5-8-3-8-8V7z",
  ],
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
type Store = { limit: number; sensitive: boolean };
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
    [limit, setLimit] = useState(5000),
    [sensitive, setSensitive] = useState(true),
    [dark, setDark] = useState(false),
    [panel, setPanel] = useState(""),
    [q, setQ] = useState(""),
    [hits, setHits] = useState<Complaint[]>([]),
    [notice, setNotice] = useState<ActivityRecord[]>([]),
    [mobile, setMobile] = useState(false),
    [collapsed,setCollapsed]=useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  function open(s: string) {
    setPanel(s);
    dialog.current?.showModal();
  }
  useEffect(() => {
    if (panel !== "Search workspace") return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      searchComplaints(q, ctrl.signal)
        .then(setHits)
        .catch((error: unknown) => {
          if (error instanceof Error && error.name === "AbortError") return;
          setHits([]);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [panel, q]);
  useEffect(() => {
    if (panel !== "Notifications") return;
    const ctrl = new AbortController();
    recentActivity(ctrl.signal)
      .then(setNotice)
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setNotice([]);
      });
    return () => ctrl.abort();
  }, [panel]);
  return (
    <Context.Provider value={{ limit, sensitive }}>
      <div className={"desk " + (dark ? "dark " : "") + (collapsed?"collapsed":"")}>
        {/* Mobile backdrop — tap outside sidebar to close */}
        {mobile && (
          <div
            className="railBackdrop"
            onClick={() => setMobile(false)}
            aria-hidden="true"
          />
        )}
        <aside id="workspace-sidebar" className={"rail " + (mobile ? "open" : "")}>
          <div className="railTop">
            <Link className="logo" aria-label="Paymate dashboard" href="/dashboard">
              pay<span>mate</span>
              <sup>.ai</sup>
            </Link>
            <button
              className="railToggle"
              aria-controls="workspace-sidebar"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed(!collapsed)}
            >
              <Icon d="M3 4h18v16H3z M9 4v16" />
            </button>
          </div>
          <small>WORKSPACE</small>
          <nav>
            {paths.map(([url, name, d]) => (
              <Link
                key={url} aria-label={name} title={name}
                aria-current={path === "/" + url ? "page" : undefined}
                onClick={() => setMobile(false)}
                href={"/" + url}
              >
                <Icon d={d} />
                <span>{name}</span>
              </Link>
            ))}
          </nav>
          <div className="railFoot">
            <button aria-label="Workspace settings" title="Workspace settings" onClick={() => open("Settings")}>
              ⚙ <span>Workspace settings</span>
            </button>
            <Person name="Admin" sub="Admin support manager" />
          </div>
        </aside>
        <div className="work">
          <header>
            <button
              className="hamb"
              aria-label={mobile ? "Close navigation" : "Open navigation"}
              aria-expanded={mobile}
              aria-controls="workspace-sidebar"
              onClick={() => setMobile(!mobile)}
            >
              {mobile ? "✕" : "☰"}
            </button>
            <span>
              Workspace　/　<b>{paths.find((p) => path === "/" + p[0])?.[1]}</b>
            </span>
            <div className="right">
              <button className="globalSearch" onClick={() => open("Search workspace")}>
                <Icon d="M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0"/> Search
              </button>
              <button
                aria-label="Notifications"
                onClick={() => open("Notifications")}
              >
                <Icon d="M5 17h14l-2-4V9a5 5 0 0 0-10 0v4z M10 20h4" />
              </button>
              <span className="avatar">AD</span>
            </div>
          </header>
          <main>{children}</main>
        </div>
        <dialog ref={dialog} className="popup" aria-label={panel} onClick={dismissBackdrop}>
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
                Allow refund approvals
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
                  setSensitive(true);
                  setLimit(5000);
                  setDark(false);
                }}
              >
                Restore preferences
              </button>
            </div>
          ) : panel === "Notifications" ? (
            notice.length ? (
              notice.map((event) => (
                <p key={event.id}>
                  {event.description}
                  <small>
                    {event.complaint_id || "Workspace"} ·{" "}
                    {stamp(event.created_at).label}
                  </small>
                </p>
              ))
            ) : (
              <p>No recent activity.</p>
            )
          ) : (
            <>
              <input
                autoFocus
                aria-label="Search cases or customers"
                placeholder="Search case, customer or payment…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {hits.map((item) => (
                <Link
                  className="searchResult"
                  key={item.id}
                  href={"/complaints?case=" + item.id}
                  onClick={() => dialog.current?.close()}
                >
                  {item.id} · {item.name}
                </Link>
              ))}
              {!hits.length && <p>No matching cases.</p>}
            </>
          )}
        </dialog>
      </div>
    </Context.Provider>
  );
}
