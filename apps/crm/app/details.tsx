"use client";
import { useEffect, useRef, useState } from "react";
import { useDesk, Badge } from "./workspace";
import { actions, money, type Case } from "./data";
export type Kind = "complaint" | "customer" | "action" | "event";
export function Fields({
  values,
}: {
  values: Record<string, string | number>;
}) {
  return (
    <dl className="fields">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
export default function Details({
  kind,
  id,
  first,
  close,
}: {
  kind: Kind;
  id: string;
  first?: string;
  close: () => void;
}) {
  const { rows, events, change, paused, limit, sensitive, log } = useDesk(),
    dlg = useRef<HTMLDialogElement>(null),
    [tab, setTab] = useState(first || "Overview"),
    [note, setNote] = useState(""),
    [tx, setTx] = useState(""),
    [retry, setRetry] = useState(false);
  useEffect(() => {
    dlg.current?.showModal();
  }, []);
  const act = actions.find((a) => a.id === id),
    ev = events.find((e) => e.id === id),
    c =
      rows.find(
        (r) => r.id === (act?.caseId || ev?.caseId || id) || r.uid === id,
      ) || rows[0],
    linked = rows.filter((r) => r.uid === c.uid),
    related = events.filter((e) => e.caseId === c.id);
  const tabs =
    kind === "customer"
      ? [
          "Overview",
          "Profile",
          "Transactions",
          "Orders",
          "Complaints",
          "Refunds",
        ]
      : kind === "complaint"
        ? [
            "Overview",
            "Customer",
            "Transaction",
            "AI timeline",
            "Evidence",
            "Conversation",
            "Related cases",
            "Notes",
            "Approval",
          ]
        : kind === "action" && c.status === "Awaiting approval"
          ? ["Overview", "Approval"]
          : ["Overview"];
  const transaction = (r: Case) => (
    <Fields
      values={{
        "Transaction ID": r.tx,
        "UTR / RRN": r.utr,
        Gateway: r.gateway,
        Method: r.method,
        Amount: money(r.amount),
        Date: r.date,
        "Order ID": r.order,
        Merchant: r.merchant,
        "Order status": r.orderState,
        "Payment status": r.payment,
        "Refund status": r.refund,
        "Related complaint": r.id,
      }}
    />
  );
  const noteBox = (
    <label>
      Employee note
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Record your findings…"
      />
    </label>
  );
  function decision(status: string) {
    change(
      c.id,
      {
        status,
        owner: "Maya Shah",
        notes: [c.notes, note].filter(Boolean).join("\n"),
      },
      status === "Created"
        ? "Evidence requested"
        : "Approval reviewed · " + status,
    );
    setNote("");
    setTab("Overview");
  }
  return (
    <dialog ref={dlg} className="drawer" onClose={close}>
      <div className="between">
        <small>{kind.toUpperCase()} DETAILS</small>
        <button aria-label="Close details" onClick={close}>
          ×
        </button>
      </div>
      <h2>
        {kind === "customer"
          ? c.name
          : kind === "action"
            ? act?.tool
            : kind === "event"
              ? ev?.description
              : c.issue}
      </h2>
      <div className="drawerMeta">
        {id}　
        <Badge
          value={
            kind === "customer"
              ? c.verified
                ? "Verified"
                : "Unverified"
              : kind === "event"
                ? ev!.severity
                : kind === "action"
                  ? act!.status
                  : c.status
          }
        />
      </div>
      <div className="tabs">
        {tabs.map((t) => (
          <button
            className={tab === t ? "chosen" : ""}
            key={t}
            onClick={() => {
              setTab(t);
              setTx("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Approval" ? (
        <>
          <h3>Refund recommendation</h3>
          <Fields
            values={{
              Case: c.id,
              Amount: money(c.amount),
              "Proposed action": "Authorize refund investigation",
              Risk: c.priority,
              "Policy decision": "Human approval required",
              "Automatic refund limit": money(limit),
              Evidence: "Captured payment · linked order " + c.order,
              "Escalation reason":
                c.amount > limit
                  ? "Amount exceeds automatic refund limit"
                  : "Flagged for manual review",
            }}
          />
          {noteBox}
          <div className="tools">
            <button
              disabled={c.status !== "Awaiting approval" || !sensitive}
              onClick={() => decision("Pending verification")}
            >
              Approve demo action
            </button>
            <button
              disabled={c.status !== "Awaiting approval"}
              onClick={() => decision("Rejected")}
            >
              Reject
            </button>
            <button
              disabled={c.status !== "Awaiting approval"}
              onClick={() => decision("Investigating")}
            >
              Request investigation
            </button>
          </div>
          <small>Decisions update this demo workspace only.</small>
        </>
      ) : kind === "event" && ev ? (
        <Fields
          values={{
            "Event ID": ev.id,
            Actor: ev.actor,
            Type: ev.type,
            Description: ev.description,
            Case: ev.caseId,
            Source: ev.source,
            Severity: ev.severity,
            Timestamp: ev.time,
            Metadata: ev.metadata,
          }}
        />
      ) : kind === "action" && act ? (
        <>
          <Fields
            values={{
              Case: c.id,
              Target: act.target,
              Risk: act.risk,
              Policy: act.policy,
              Duration: act.duration,
              Attempts: retry ? 2 : 1,
              Error: act.status === "Failed" ? "Gateway timeout" : "None",
              Verification: c.refund,
            }}
          />
          <h3>Tool input</h3>
          <pre>
            {JSON.stringify(
              {
                case_id: c.id,
                payment_id: c.tx,
                ...(act.category === "Write"
                  ? { amount_paise: c.amount * 100 }
                  : {}),
              },
              null,
              2,
            )}
          </pre>
          <h3>Sanitized tool output</h3>
          <pre>
            {JSON.stringify(
              {
                status: act.status,
                gateway: c.gateway,
                verification: c.refund,
              },
              null,
              2,
            )}
          </pre>
          <h3>Decision summary</h3>
          <p>
            {act.status === "Failed"
              ? "Gateway response unavailable. Reconciliation is required."
              : act.policy === "Approval required"
                ? "Refund requires an employee decision before execution."
                : "The tool is permitted for this linked payment record."}
          </p>
          {act.status === "Failed" && (
            <button
              disabled={retry || paused}
              onClick={() => {
                setRetry(true);
                log(c.id, "Reconciliation retry requested");
              }}
            >
              {retry ? "Retry requested" : "Request reconciliation retry"}
            </button>
          )}
        </>
      ) : kind === "customer" ? (
        <>
          {tab === "Overview" ? (
            <Fields
              values={{
                Transactions: linked.length,
                Complaints: linked.length,
                Spending: money(linked.reduce((s, r) => s + r.amount, 0)),
                Refunds: money(
                  linked
                    .filter((r) => r.refund === "Verified")
                    .reduce((s, r) => s + r.amount, 0),
                ),
              }}
            />
          ) : tab === "Profile" ? (
            <Fields
              values={{
                Name: c.name,
                Email: c.email,
                Phone: c.phone,
                "Customer ID": c.uid,
                Verification: c.verified ? "Verified" : "Unverified",
              }}
            />
          ) : tab === "Transactions" && tx ? (
            <>
              <button onClick={() => setTx("")}>← Transactions</button>
              {transaction(linked.find((r) => r.tx === tx)!)}
            </>
          ) : (
            linked
              .filter((r) => tab !== "Refunds" || r.refund !== "Not initiated")
              .map((r) => (
                <div className="item" key={r.id}>
                  <b>
                    {tab === "Orders"
                      ? r.order
                      : tab === "Complaints"
                        ? r.id
                        : tab === "Refunds"
                          ? "RF-" + r.tx.slice(4)
                          : r.tx}
                  </b>
                  <span>
                    {r.merchant} · {money(r.amount)} · {r.date}
                  </span>
                  {tab === "Transactions" ? (
                    <button onClick={() => setTx(r.tx)}>Inspect</button>
                  ) : (
                    <Badge
                      value={
                        tab === "Orders"
                          ? r.orderState
                          : tab === "Refunds"
                            ? r.refund
                            : r.status
                      }
                    />
                  )}
                </div>
              ))
          )}
          {tab === "Refunds" &&
            linked.every((r) => r.refund === "Not initiated") && (
              <p>No refunds recorded.</p>
            )}
        </>
      ) : tab === "Overview" ? (
        <>
          <Fields
            values={{
              Customer: c.name,
              Merchant: c.merchant,
              Category: c.category,
              Amount: money(c.amount),
              Priority: c.priority,
              "Payment status": c.payment,
              "Order status": c.orderState,
              "Refund status": c.refund,
            }}
          />
          <h3>AI case summary</h3>
          <p>
            {c.name} reported {c.issue.toLowerCase()} with {c.merchant}. The
            linked payment shows {money(c.amount)} captured.{" "}
            {c.status === "Resolved"
              ? "The refund has been verified."
              : "The case is currently " + c.status.toLowerCase() + "."}
          </p>
          <label>
            Assigned to
            <select
              value={c.owner}
              onChange={(e) =>
                change(c.id, { owner: e.target.value }, "Case reassigned")
              }
            >
              <option>Paymate AI</option>
              <option>Maya Shah</option>
            </select>
          </label>
          <button
            onClick={() =>
              change(
                c.id,
                { status: "Escalated", owner: "Maya Shah" },
                "Escalated for investigation",
              )
            }
          >
            Escalate case
          </button>
        </>
      ) : tab === "Customer" ? (
        <Fields
          values={{
            Name: c.name,
            Email: c.email,
            Phone: c.phone,
            "Customer ID": c.uid,
          }}
        />
      ) : tab === "Transaction" ? (
        transaction(c)
      ) : tab === "AI timeline" ? (
        related.map((e) => (
          <div key={e.id} className="item">
            <b>{e.description}</b>
            <small>
              {e.actor} · {e.time}
            </small>
          </div>
        ))
      ) : tab === "Evidence" ? (
        <>
          <h3>Payment receipt · demo evidence</h3>
          {transaction(c)}
        </>
      ) : tab === "Conversation" ? (
        <div className="item">
          <b>{c.name}</b>
          <p>
            I need help with my {c.merchant} payment of {money(c.amount)}. My
            issue is {c.issue.toLowerCase()}.
          </p>
          <small>{c.date} · Customer portal</small>
        </div>
      ) : tab === "Related cases" ? (
        linked
          .filter((r) => r.id !== c.id)
          .map((r) => (
            <div className="item" key={r.id}>
              <b>{r.id}</b>
              {r.issue}
              <Badge value={r.status} />
            </div>
          ))
      ) : (
        <>
          <p>{c.notes || "No employee notes yet."}</p>
          {noteBox}
          <button
            disabled={!note.trim()}
            onClick={() => {
              change(
                c.id,
                { notes: [c.notes, note].filter(Boolean).join("\n") },
                "Employee note added",
              );
              setNote("");
            }}
          >
            Add note
          </button>
        </>
      )}
    </dialog>
  );
}
