"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Grid, { type Row } from "./grid";
import Details, { type Kind, Fields } from "./details";
import { useDesk, Badge } from "./workspace";
import { actions, money } from "./data";
const titles = {
  complaint: ["All complaints", "Manage and investigate customer issues."],
  customer: [
    "Customers",
    "Explore customer profiles and linked payment history.",
  ],
  action: [
    "Agent operations",
    "Inspect tool executions and review requests for human approval.",
  ],
  event: [
    "Activity center",
    "Follow the simulated event feed and explore historical records.",
  ],
};
export default function Records({ kind }: { kind: Kind }) {
  const { rows, events, paused, setPaused } = useDesk(),
    params = useSearchParams(),
    category = params.get("category") || "",
    caseParam = params.get("case") || "",
    [id, setId] = useState(caseParam),
    [tab, setTab] = useState(
      params.get("tab") || (kind === "event" ? "Live feed" : "All"),
    ),
    [hold, setHold] = useState(false),
    [auto, setAuto] = useState(false),
    [cursor, setCursor] = useState(6),
    [type, setType] = useState("All"),
    [severity, setSeverity] = useState("All"),
    [frozen, setFrozen] = useState(events);
  useEffect(() => {
    if (kind !== "event" || hold || tab !== "Live feed") return;
    const timer = setInterval(
      () => setCursor((n) => Math.min(events.length, n + 1)),
      4500,
    );
    return () => clearInterval(timer);
  }, [kind, hold, tab, events.length]);
  const cases = rows.filter((c) => !category || c.category === category);
  const customers = Array.from(new Set(rows.map((c) => c.uid))).map((uid) => {
    const a = rows.filter((c) => c.uid === uid),
      c = a[0];
    return {
      "Customer ID": uid,
      Customer: c.name,
      Email: c.email,
      Phone: c.phone,
      Transactions: String(a.length),
      Spending: money(a.reduce((s, r) => s + r.amount, 0)),
      Complaints: String(a.length),
      "Open complaints": String(
        a.filter((r) => !["Resolved", "Rejected"].includes(r.status)).length,
      ),
      Refunds: money(
        a
          .filter((r) => r.refund === "Verified")
          .reduce((s, r) => s + r.amount, 0),
      ),
      "Last activity": c.updated,
      Verification: c.verified ? "Verified" : "Unverified",
    };
  });
  const executions = actions.map((a) => {
    const c = rows.find((c) => c.id === a.caseId)!;
    return {
      "Action ID": a.id,
      Case: a.caseId,
      Tool: a.tool,
      Category: a.category,
      Target: a.target,
      Risk: a.risk,
      Policy: a.policy,
      Execution:
        a.status === "Blocked" && c.status !== "Awaiting approval"
          ? "Reviewed"
          : a.status,
      Duration: a.duration,
      Timestamp: a.time,
    };
  });
  let data: Row[],
    visible: string[],
    filters: string[],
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
        Created: c.date,
        Updated: c.updated,
        Gateway: c.gateway,
        Method: c.method,
        "Resolution type": c.resolution,
        "Transaction ID": c.tx,
        UTR: c.utr,
        "Order ID": c.order,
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
    tabs = ["All", "Investigating", "Awaiting approval", "Resolved"];
  } else if (kind === "customer") {
    data = customers;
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
      ["Total customers", customers.length],
      [
        "Active cases",
        rows.filter((c) => !["Resolved", "Rejected"].includes(c.status)).length,
      ],
      [
        "Verified customers",
        customers.filter((c) => c.Verification === "Verified").length,
      ],
    ];
  } else if (kind === "action") {
    data = executions.filter(
      (a) =>
        tab === "All" ||
        a.Execution === (tab === "Approvals" ? "Blocked" : tab),
    );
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
        executions.filter((a) => a.Execution === "Completed").length,
      ],
      [
        "Awaiting approval",
        executions.filter((a) => a.Execution === "Blocked").length,
      ],
      [
        "Failed actions",
        executions.filter((a) => a.Execution === "Failed").length,
      ],
    ];
  } else {
    data = events.map((e) => ({
      "Event ID": e.id,
      Type: e.type,
      Actor: e.actor,
      Description: e.description,
      Case: e.caseId,
      Source: e.source,
      Severity: e.severity,
      Timestamp: e.time,
      Metadata: e.metadata,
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
  const feed = (hold ? frozen : events)
    .slice(-cursor)
    .filter(
      (e) =>
        (type === "All" || e.type === type) &&
        (severity === "All" || e.severity === severity),
    );
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>{titles[kind][0]}</h1>
          <p>{titles[kind][1]}</p>
        </div>
        {kind === "action" && (
          <button onClick={() => setPaused(!paused)}>
            {paused ? "▶ Resume agent" : "Ⅱ Pause agent"}
          </button>
        )}
      </div>
      {metrics.length > 0 && (
        <div className="metrics">
          {metrics.map(([title, v], i) => (
            <div className={"metric tone" + i} key={title}>
              <span>{title}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}
      {kind === "action" && (
        <p>
          <Badge value={paused ? "Paused" : "Agent online"} />
        </p>
      )}
      {category && (
        <p>
          Category · {category}　<a href="/complaints">Clear</a>
        </p>
      )}
      {tabs.length > 0 && (
        <div className="tabs">
          {tabs.map((t) => (
            <button
              key={t}
              className={t === tab ? "chosen" : ""}
              onClick={() => setTab(t)}
            >
              {t}
              {kind === "complaint"
                ? "　" +
                  cases.filter((c) => t === "All" || c.status === t).length
                : ""}
            </button>
          ))}
        </div>
      )}
      {kind === "event" && tab === "Live feed" ? (
        <section className="panel">
          <div className="sectionHead">
            <h2>Event stream</h2>
            <Badge value={hold ? "Paused" : "Demo online"} />
          </div>
          <div className="tools">
            <button
              onClick={() => {
                setFrozen(events);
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
              {["All", ...new Set(events.map((e) => e.type))].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <select
              aria-label="Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              {["All", "Info", "Warning", "Error"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          <div
            className="feed"
            ref={(el) => {
              if (el && auto && !hold) el.scrollTop = 0;
            }}
          >
            {feed.map((e) => (
              <details key={e.id}>
                <summary>
                  <i />{" "}
                  <span>
                    <b>{e.description}</b>
                    <small>
                      {e.caseId} · {e.actor}
                    </small>
                  </span>
                  <time>{e.time}</time>
                </summary>
                <Fields
                  values={{
                    Source: e.source,
                    Type: e.type,
                    Severity: e.severity,
                    Metadata: e.metadata,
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
          onView={(r) => setId(r[columns[0]])}
          action={kind === "action" ? "Inspect" : "View"}
        />
      )}
      {id && (
        <Details
          kind={kind}
          id={id}
          first={tab === "Approvals" ? "Approval" : "Overview"}
          close={() => setId("")}
        />
      )}
    </>
  );
}
