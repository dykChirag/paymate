"use client";
import {LoadingSurface} from "./presentation";
import { useEffect, useState, startTransition } from "react";
import { useSearchParams } from "next/navigation";
import Grid, { type Row } from "./grid";
import Details, { type Kind, Fields } from "./details";
import { Badge } from "./workspace";
import { money } from "./data";
import {
  stamp,
  useList,
  type ActionRecord,
  type ActivityRecord,
  type Complaint,
  type UserRecord,
} from "./remote";
const titles = {
  complaint: ["All complaints", "Manage and investigate customer issues."],
  customer: [
    "Customers",
    "Explore customer profiles and linked payment history.",
  ],
  action: [
    "Agent operations",
    "Inspect recorded tool executions and requests waiting for approval.",
  ],
  event: [
    "Activity center",
    "Follow case and employee events stored for this workspace.",
  ],
};
const resources = {
  complaint: "complaints",
  customer: "users",
  action: "agent-actions",
  event: "activity",
} as const;
export default function Records({ kind }: { kind: Kind }) {
  const params = useSearchParams(),
    category = params.get("category") || "",
    caseParam = params.get("case") || "",
    [id, setId] = useState(caseParam),
    [tab, setTab] = useState(
      params.get("tab") || (kind === "event" ? "Live feed" : "All"),
    ),
    [hold, setHold] = useState(false),
    [auto, setAuto] = useState(false),
    [type, setType] = useState("All"),
    [severity, setSeverity] = useState("All"),
    [frozen, setFrozen] = useState<ActivityRecord[]>([]);
  const poll = kind === "event" && tab === "Live feed" && !hold ? 8000 : 0;
  const { rows, error, loading, reload } = useList<
    Complaint | UserRecord | ActionRecord | ActivityRecord
  >(resources[kind], poll);
  useEffect(() => {
    if (caseParam) startTransition(() => setId(caseParam));
  }, [caseParam]);
  const complaints = (kind === "complaint" ? rows || [] : []) as Complaint[];
  const users = (kind === "customer" ? rows || [] : []) as UserRecord[];
  const executions = (kind === "action" ? rows || [] : []) as ActionRecord[];
  const events = (kind === "event" ? rows || [] : []) as ActivityRecord[];
  const cases = complaints.filter((c) => !category || c.category === category);
  let data: Row[] = [],
    visible: string[] = [],
    filters: string[] = [],
    tabs: string[] = [],
    metrics: (string | number)[][] = [];
  if (kind === "complaint") {
    data = cases
      .filter((c) => tab === "All" || c.status === tab)
      .map((c) => ({
        "Case ID": c.id,
        Customer: c.name,
        Email: c.email,
        Category: c.category,
        Issue: c.issue,
        Merchant: c.merchant,
        Amount: money(c.amount),
        Priority: c.priority,
        Status: c.status,
        "Assigned to": c.owner,
        Created: stamp(c.created_at).date,
        Updated: stamp(c.updated_at).label,
        Gateway: c.gateway || "—",
        Method: c.method || "—",
        "Resolution type": c.resolution,
        "Transaction ID": c.transaction_id || "—",
        UTR: c.utr || "—",
        "Order ID": c.order_id || "—",
      }));
    visible = ["Case ID", "Customer", "Issue", "Amount", "Priority", "Status"];
    filters = [
      "Category",
      "Issue",
      "Merchant",
      "Gateway",
      "Method",
      "Status",
      "Priority",
      "Assigned to",
      "Resolution type",
    ];
    tabs = ["All", "Investigating", "Blocked", "Awaiting approval", "Resolved"];
  } else if (kind === "customer") {
    data = users.map((user) => ({
      "Customer ID": user.id,
      Customer: user.name,
      Email: user.email,
      Phone: user.phone || "—",
      Transactions: String(user.transactions),
      Spending: money(user.spending),
      Complaints: String(user.complaints),
      "Open complaints": String(user.open_complaints),
      Refunds: money(user.refunds),
      "Last activity": stamp(user.last_activity).label,
      Verification: user.verified ? "Verified" : "Unverified",
    }));
    visible = [
      "Customer ID",
      "Customer",
      "Transactions",
      "Spending",
      "Open complaints",
      "Verification",
    ];
    filters = ["Verification"];
    metrics = [
      ["Total customers", users.length],
      [
        "Active cases",
        users.reduce((sum, user) => sum + Number(user.open_complaints), 0),
      ],
      [
        "Verified customers",
        users.filter((user) => user.verified).length,
      ],
    ];
  } else if (kind === "action") {
    data = executions
      .filter(
        (action) =>
          tab === "All" ||
          action.status === (tab === "Approvals" ? "Blocked" : tab),
      )
      .map((action) => ({
        "Action ID": action.id,
        Case: action.complaint_id,
        Tool: action.tool,
        Category: action.category,
        Target: action.target,
        Risk: action.risk,
        Policy: action.policy,
        Execution: action.status,
        Duration: action.duration,
        Timestamp: stamp(action.created_at).label,
      }));
    visible = [
      "Action ID",
      "Tool",
      "Case",
      "Risk",
      "Policy",
      "Execution",
      "Duration",
    ];
    filters = ["Category", "Target", "Risk", "Policy", "Execution"];
    tabs = ["All", "Running", "Approvals", "Failed"];
    metrics = [
      ["Tool executions", executions.length],
      [
        "Completed",
        executions.filter((action) => action.status === "Completed").length,
      ],
      [
        "Awaiting approval",
        executions.filter((action) => action.status === "Blocked").length,
      ],
      [
        "Failed actions",
        executions.filter((action) => action.status === "Failed").length,
      ],
    ];
  } else {
    data = events.map((event) => ({
      "Event ID": event.id,
      Type: event.type,
      Actor: event.actor,
      Description: event.description,
      Case: event.complaint_id || "—",
      Source: event.source,
      Severity: event.severity,
      Timestamp: stamp(event.created_at).label,
      Metadata: event.metadata,
    }));
    visible = [
      "Event ID",
      "Description",
      "Actor",
      "Case",
      "Severity",
      "Timestamp",
    ];
    filters = ["Type", "Actor", "Severity", "Source"];
    tabs = ["Live feed", "Historical logs"];
  }
  const columns = data[0] ? Object.keys(data[0]) : visible;
  const feed = (hold ? frozen : events).filter(
    (event) =>
      (type === "All" || event.type === type) &&
      (severity === "All" || event.severity === severity),
  );
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>{titles[kind][0]}</h1>
          <p>{titles[kind][1]}</p>
        </div>
      </div>
      {loading && <LoadingSurface label="Loading records"/>}
      {error && (
        <p className="empty">
          {error} <button onClick={reload}>Retry</button>
        </p>
      )}
      {rows && (
        <>
          {metrics.length > 0 && (
            <div className="metrics">
              {metrics.map(([title, value], i) => (
                <div className={"metric tone" + i} key={title}>
                  <span>{title}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          )}
          {category && (
            <p>
              Category · {category}　<a href="/complaints">Clear</a>
            </p>
          )}
          {tabs.length > 0 && (
            <div className="tabs">
              {tabs.map((item) => (
                <button
                  key={item}
                  className={item === tab ? "chosen" : ""}
                  onClick={() => setTab(item)}
                >
                  {item}
                  {kind === "complaint"
                    ? "　" +
                      cases.filter((c) => item === "All" || c.status === item)
                        .length
                    : ""}
                </button>
              ))}
            </div>
          )}
          {kind === "event" && tab === "Live feed" ? (
            <section className="panel">
              <div className="sectionHead">
                <h2>Event stream</h2>
                <Badge value={hold ? "Paused" : "Live"} />
              </div>
              <div className="tools">
                <button
                  onClick={() => {
                    if (hold) reload();
                    else setFrozen(events);
                    setHold(!hold);
                  }}
                >
                  {hold ? "Resume feed" : "Pause feed"}
                </button>
                <label>
                  <input
                    type="checkbox"
                    checked={auto}
                    onChange={(e) => setAuto(e.target.checked)}
                  />{" "}
                  Auto-scroll
                </label>
                <select
                  aria-label="Event type"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                >
                  {["All", ...new Set(events.map((event) => event.type))].map(
                    (item) => (
                      <option key={item}>{item}</option>
                    ),
                  )}
                </select>
                <select
                  aria-label="Severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                >
                  {["All", "Info", "Warning", "Error"].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>
              <div
                className="feed"
                ref={(el) => {
                  if (el && auto && !hold) el.scrollTop = 0;
                }}
              >
                {feed.map((event) => (
                  <details key={event.id}>
                    <summary>
                      <i />{" "}
                      <span>
                        <b>{event.description}</b>
                        <small>
                          {event.complaint_id || "Workspace"} · {event.actor}
                        </small>
                      </span>
                      <time>{stamp(event.created_at).label}</time>
                    </summary>
                    <Fields
                      values={{
                        Source: event.source,
                        Type: event.type,
                        Severity: event.severity,
                        Metadata: event.metadata,
                      }}
                    />
                  </details>
                ))}
                {!feed.length && <p>No matching events.</p>}
              </div>
            </section>
          ) : (
            <Grid
              key={kind + tab + category}
              rows={data}
              columns={columns}
              initial={visible}
              filters={filters}
              selectable={kind === "complaint"}
              onView={(row) => setId(row[columns[0]])}
              action={kind === "action" ? "Inspect" : "View"}
            />
          )}
        </>
      )}
      {id && (
        <Details
          key={kind + id}
          kind={kind}
          id={id}
          first={tab === "Approvals" ? "Approval" : "Overview"}
          close={() => setId("")}
          onSaved={reload}
        />
      )}
    </>
  );
}
