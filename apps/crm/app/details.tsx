"use client";
import {LoadingSurface,dismissBackdrop} from "./presentation";
import { useEffect, useRef, useState, startTransition } from "react";
import { useDesk, Badge } from "./workspace";
import { money } from "./data";
import catalog from "../../customer/lib/agent/policy-catalog.json";
import {
  record,
  saveComplaint,
  stamp,
  type ActionRecord,
  type ActivityRecord,
  type Complaint,
  type UserRecord,
} from "./remote";
export type Kind = "complaint" | "customer" | "action" | "event";
export function Fields({
  values,
}: {
  values: Record<string, string | number>;
}) {
  return (
    <dl className="fields">
      {Object.entries(values).map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
const blank = (value: string | number | null | undefined) =>
  value === null || value === undefined || value === "" ? "—" : String(value);

const ruleCatalog = catalog as Record<
  string,
  { name: string; action: string }
>;

function policyFrom(complaint: Complaint) {
  const raw =
    complaint.actions?.find((row) => row.tool === "evaluate_policy")?.policy ||
    "";
  const [gate = "", listed = ""] = raw.split("·").map((part) => part.trim());
  if (gate !== "STOP" && gate !== "APPROVAL" && gate !== "AUTO") return null;
  const rules = listed
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id in ruleCatalog);
  return { gate, rules };
}

function PolicyDecision({ complaint }: { complaint: Complaint }) {
  const decision = policyFrom(complaint);
  if (!decision) return null;
  const solved = decision.gate === "AUTO" && complaint.status === "Resolved";
  const heading =
    decision.gate === "STOP"
      ? "Refund blocked"
      : solved
        ? "Refund completed"
        : decision.gate === "AUTO"
          ? "Automatic refund allowed"
          : "Waiting for approval";
  const lead =
    decision.gate === "STOP"
      ? "Paymate AI stopped the refund under these rules."
      : solved
        ? "Paymate AI refunded the original payment and closed this case."
        : decision.gate === "AUTO"
          ? "Paymate AI can complete this refund under these rules."
          : "Paymate AI is waiting for a person under these rules.";
  return (
    <>
      <h3>{heading}</h3>
      <p>{lead}</p>
      {decision.rules.map((id) => (
        <div key={id}>
          <b>
            {id} · {ruleCatalog[id].name}
          </b>
          <p>{ruleCatalog[id].action}</p>
        </div>
      ))}
    </>
  );
}

export default function Details({
  kind,
  id,
  first,
  close,
  onSaved,
}: {
  kind: Kind;
  id: string;
  first?: string;
  close: () => void;
  onSaved: () => void;
}) {
  const { limit, sensitive } = useDesk(),
    dlg = useRef<HTMLDialogElement>(null),
    [tab, setTab] = useState(first || "Overview"),
    [note, setNote] = useState(""),
    [tx, setTx] = useState(""),
    [nonce, setNonce] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [complaint, setComplaint] = useState<Complaint | null>(null),
    [user, setUser] = useState<UserRecord | null>(null),
    [action, setAction] = useState<ActionRecord | null>(null),
    [event, setEvent] = useState<ActivityRecord | null>(null);
  useEffect(() => {
    dlg.current?.showModal();
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    let ignore = false;
    (async () => {
      startTransition(() => setError(""));
      try {
        const path = encodeURIComponent(id);
        if (kind === "event") {
          const next = await record<ActivityRecord>(
            "/api/activity/" + path,
            ctrl.signal,
          );
          if (!ignore) setEvent(next);
          return;
        }
        if (kind === "customer") {
          const next = await record<UserRecord>(
            "/api/users/" + path,
            ctrl.signal,
          );
          if (!ignore) setUser(next);
          return;
        }
        if (kind === "action") {
          const next = await record<ActionRecord>(
            "/api/agent-actions/" + path,
            ctrl.signal,
          );
          const linked = await record<Complaint>(
            "/api/complaints/" + encodeURIComponent(next.complaint_id),
            ctrl.signal,
          );
          const owner = await record<UserRecord>(
            "/api/users/" + encodeURIComponent(linked.user_id),
            ctrl.signal,
          );
          if (ignore) return;
          setAction(next);
          setComplaint(linked);
          setUser(owner);
          return;
        }
        const next = await record<Complaint>(
          "/api/complaints/" + path,
          ctrl.signal,
        );
        const owner = await record<UserRecord>(
          "/api/users/" + encodeURIComponent(next.user_id),
          ctrl.signal,
        );
        if (ignore) return;
        setComplaint(next);
        setUser(owner);
      } catch (reason) {
        if (ignore || ctrl.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Request failed");
      }
    })();
    return () => {
      ignore = true;
      ctrl.abort();
    };
  }, [kind, id, nonce]);
  const ready =
    kind === "event"
      ? event
      : kind === "customer"
        ? user
        : complaint && user && (kind !== "action" || action);
  const cases = user?.cases ?? [];
  const owners = Array.from(
    new Set([complaint?.owner, "Paymate AI", "Maya Shah"].filter(Boolean)),
  ) as string[];
  async function save(patch: Record<string, string>) {
    if (!complaint) return false;
    setBusy(true);
    setError("");
    try {
      await saveComplaint(complaint.id, patch);
      onSaved();
      setNonce((n) => n + 1);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function decision(status: string) {
    if (!complaint) return;
    const patch: Record<string, string> = { status, owner: "Maya Shah" };
    if (note.trim())
      patch.notes = [complaint.notes, note.trim()].filter(Boolean).join("\n");
    if (await save(patch)) {
      setNote("");
      setTab("Overview");
    }
  }
  const transaction = (row: Complaint) => (
    <Fields
      values={{
        "Transaction ID": blank(row.transaction_id),
        "UTR / RRN": blank(row.utr),
        Gateway: blank(row.gateway),
        Method: blank(row.method),
        Amount: money(row.amount),
        Date: stamp(row.created_at).date,
        "Order ID": blank(row.order_id),
        Merchant: row.merchant,
        "Order status": blank(row.order_status),
        "Payment status": blank(row.payment_status),
        "Refund status": blank(row.refund_status),
        "Related complaint": row.id,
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
  const tabs =
    kind === "customer"
      ? ["Overview", "Profile", "Transactions", "Orders", "Complaints", "Refunds"]
      : kind === "complaint"
        ? [
            "Overview",
            "Customer",
            "Transaction",
            "Timeline",
            "Evidence",
            "Conversation",
            "Related cases",
            "Notes",
            "Approval",
          ]
        : kind === "action" && complaint?.status === "Awaiting approval"
          ? ["Overview", "Approval"]
          : ["Overview"];
  const title =
    kind === "customer"
      ? user?.name
      : kind === "action"
        ? action?.tool
        : kind === "event"
          ? event?.description
          : complaint?.issue;
  const badge =
    kind === "customer"
      ? user?.verified
        ? "Verified"
        : "Unverified"
      : kind === "event"
        ? event?.severity
        : kind === "action"
          ? action?.status
          : complaint?.status;
  return (
    <dialog ref={dlg} className="drawer" onClick={dismissBackdrop} onClose={close}>
      <div className="between">
        <small>{kind.toUpperCase()} DETAILS</small>
        <button aria-label="Close details" onClick={close}>
          ×
        </button>
      </div>
      <h2>{title || "Record"}</h2>
      <div className="drawerMeta">
        {id}　{badge && <Badge value={badge} />}
      </div>
      {error && <p>{error}</p>}
      {!ready && !error && <LoadingSurface label="Loading record"/>}
      {ready && (
        <>
          <div className="tabs">
            {tabs.map((item) => (
              <button
                className={tab === item ? "chosen" : ""}
                key={item}
                onClick={() => {
                  setTab(item);
                  setTx("");
                }}
              >
                {item}
              </button>
            ))}
          </div>
          {tab === "Approval" && complaint ? (
            <>
              <PolicyDecision complaint={complaint} />
              <h3>Refund recommendation</h3>
              <Fields
                values={{
                  Case: complaint.id,
                  Amount: money(complaint.amount),
                  "Proposed action": "Authorize refund investigation",
                  Risk: complaint.priority,
                  "Policy decision":
                    policyFrom(complaint)?.gate === "STOP"
                      ? "Refund blocked"
                      : policyFrom(complaint)?.gate === "AUTO"
                        ? "Automatic refund allowed"
                        : "Human approval required",
                  "Automatic refund limit": money(limit),
                  Evidence:
                    "Captured payment · linked order " +
                    blank(complaint.order_id),
                  "Escalation reason":
                    Number(complaint.amount) > limit
                      ? "Amount exceeds automatic refund limit"
                      : "Flagged for manual review",
                }}
              />
              {noteBox}
              <div className="tools">
                <button
                  disabled={
                    busy ||
                    complaint.status !== "Awaiting approval" ||
                    !sensitive
                  }
                  onClick={() => decision("Pending verification")}
                >
                  Approve refund
                </button>
                <button
                  disabled={busy || complaint.status !== "Awaiting approval"}
                  onClick={() => decision("Rejected")}
                >
                  Reject
                </button>
                <button
                  disabled={busy || complaint.status !== "Awaiting approval"}
                  onClick={() => decision("Investigating")}
                >
                  Request investigation
                </button>
              </div>
              <small>Decisions are saved on the complaint record.</small>
            </>
          ) : kind === "event" && event ? (
            <Fields
              values={{
                "Event ID": event.id,
                Actor: event.actor,
                Type: event.type,
                Description: event.description,
                Case: blank(event.complaint_id),
                Source: event.source,
                Severity: event.severity,
                Timestamp: stamp(event.created_at).label,
                Metadata: event.metadata,
              }}
            />
          ) : kind === "action" && action && complaint ? (
            <>
              <Fields
                values={{
                  Case: complaint.id,
                  Target: action.target,
                  Risk: action.risk,
                  Policy: action.policy,
                  Duration: action.duration,
                  Status: action.status,
                  Verification: blank(complaint.refund_status),
                }}
              />
              <h3>Tool input</h3>
              <pre>
                {JSON.stringify(
                  {
                    case_id: complaint.id,
                    payment_id: complaint.transaction_id,
                    ...(action.category === "Write"
                      ? { amount_paise: Number(complaint.amount) * 100 }
                      : {}),
                  },
                  null,
                  2,
                )}
              </pre>
              <h3>Recorded tool output</h3>
              <pre>
                {JSON.stringify(
                  {
                    status: action.status,
                    gateway: complaint.gateway,
                    verification: complaint.refund_status,
                  },
                  null,
                  2,
                )}
              </pre>
              <h3>Decision summary</h3>
              <p>
                {action.status === "Failed"
                  ? "The recorded execution failed. The case stays open until the payment status is reconciled."
                  : action.policy === "Approval required"
                    ? "This refund was recorded as waiting for an employee decision."
                    : "The tool execution is recorded against the linked payment."}
              </p>
            </>
          ) : kind === "customer" && user ? (
            <>
              {tab === "Overview" ? (
                <Fields
                  values={{
                    Transactions: user.transactions,
                    Complaints: user.complaints,
                    "Open complaints": user.open_complaints,
                    Spending: money(user.spending),
                    Refunds: money(user.refunds),
                    "Last activity": stamp(user.last_activity).label,
                  }}
                />
              ) : tab === "Profile" ? (
                <Fields
                  values={{
                    Name: user.name,
                    Email: user.email,
                    Phone: user.phone || "—",
                    "Customer ID": user.id,
                    Verification: user.verified ? "Verified" : "Unverified",
                  }}
                />
              ) : tab === "Transactions" && tx ? (
                <>
                  <button onClick={() => setTx("")}>← Transactions</button>
                  {(() => {
                    const match = cases.find((row) => row.transaction_id === tx);
                    return match ? (
                      transaction(match)
                    ) : (
                      <p>Payment record unavailable.</p>
                    );
                  })()}
                </>
              ) : (
                cases
                  .filter(
                    (row) =>
                      tab !== "Refunds" ||
                      (row.refund_status && row.refund_status !== "Not initiated"),
                  )
                  .map((row) => (
                    <div className="item" key={row.id}>
                      <b>
                        {tab === "Orders"
                          ? blank(row.order_id)
                          : tab === "Complaints"
                            ? row.id
                            : tab === "Refunds"
                              ? "RF-" + (row.transaction_id || row.id).slice(-6)
                              : blank(row.transaction_id)}
                      </b>
                      <span>
                        {row.merchant} · {money(row.amount)} ·{" "}
                        {stamp(row.created_at).date}
                      </span>
                      {tab === "Transactions" && row.transaction_id ? (
                        <button onClick={() => setTx(row.transaction_id || "")}>
                          Inspect
                        </button>
                      ) : (
                        <Badge
                          value={
                            tab === "Orders"
                              ? blank(row.order_status)
                              : tab === "Refunds"
                                ? blank(row.refund_status)
                                : row.status
                          }
                        />
                      )}
                    </div>
                  ))
              )}
              {tab === "Refunds" &&
                cases.every(
                  (row) =>
                    !row.refund_status || row.refund_status === "Not initiated",
                ) && <p>No refunds recorded.</p>}
            </>
          ) : complaint && user && tab === "Overview" ? (
            <>
              <Fields
                values={{
                  Customer: complaint.name,
                  Merchant: complaint.merchant,
                  Category: complaint.category,
                  Amount: money(complaint.amount),
                  Priority: complaint.priority,
                  "Payment status": blank(complaint.payment_status),
                  "Order status": blank(complaint.order_status),
                  "Refund status": blank(complaint.refund_status),
                }}
              />
              <PolicyDecision complaint={complaint} />
              <h3>Case summary</h3>
              <p>
                {complaint.name} reported {complaint.issue.toLowerCase()} with{" "}
                {complaint.merchant}. The linked payment is{" "}
                {money(complaint.amount)}.{" "}
                {complaint.status === "Resolved"
                  ? "The refund has been verified."
                  : "The case is currently " +
                    complaint.status.toLowerCase() +
                    "."}
              </p>
              <label>
                Assigned to
                <select
                  value={complaint.owner}
                  disabled={busy}
                  onChange={(e) => save({ owner: e.target.value })}
                >
                  {owners.map((owner) => (
                    <option key={owner}>{owner}</option>
                  ))}
                </select>
              </label>
              <button
                disabled={busy}
                onClick={() =>
                  save({ status: "Escalated", owner: "Maya Shah" })
                }
              >
                Escalate case
              </button>
            </>
          ) : complaint && user && tab === "Customer" ? (
            <Fields
              values={{
                Name: user.name,
                Email: user.email,
                Phone: user.phone || "—",
                "Customer ID": user.id,
              }}
            />
          ) : complaint && tab === "Transaction" ? (
            transaction(complaint)
          ) : complaint && tab === "Timeline" ? (
            (complaint.activity ?? []).map((item) => (
              <div key={item.id} className="item">
                <b>{item.description}</b>
                <small>
                  {item.actor} · {stamp(item.created_at).label}
                </small>
              </div>
            ))
          ) : complaint && tab === "Evidence" ? (
            <>
              <h3>Linked payment</h3>
              {transaction(complaint)}
            </>
          ) : complaint && tab === "Conversation" ? (
            <div className="item">
              <b>{complaint.name}</b>
              <p>{complaint.issue}</p>
              <small>
                {stamp(complaint.created_at).label} · Customer portal
              </small>
            </div>
          ) : complaint && tab === "Related cases" ? (
            cases.filter((row) => row.id !== complaint.id).length ? (
              cases
                .filter((row) => row.id !== complaint.id)
                .map((row) => (
                  <div className="item" key={row.id}>
                    <b>{row.id}</b>
                    {row.issue}
                    <Badge value={row.status} />
                  </div>
                ))
            ) : (
              <p>No other cases for this customer.</p>
            )
          ) : (
            complaint && (
              <>
                <p>{complaint.notes || "No employee notes yet."}</p>
                {noteBox}
                <button
                  disabled={busy || !note.trim()}
                  onClick={async () => {
                    const saved = await save({
                      notes: [complaint.notes, note.trim()]
                        .filter(Boolean)
                        .join("\n"),
                    });
                    if (saved) setNote("");
                  }}
                >
                  Add note
                </button>
              </>
            )
          )}
        </>
      )}
    </dialog>
  );
}
