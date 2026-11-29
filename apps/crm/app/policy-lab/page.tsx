"use client";
import { useState } from "react";
import { Spinner } from "../presentation";
import scenarios from "../../../customer/lib/agent/scenarios.json";
import catalog from "../../../customer/lib/agent/policy-catalog.json";
import type { replay } from "../../../customer/lib/agent/replay";

export default function PolicyLab() {
  const [id, setId] = useState(scenarios[0].id),
    [result, setResult] = useState<ReturnType<typeof replay> | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/agent/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: id }),
      });
      if (!res.ok) throw Error();
      setResult(await res.json());
    } catch {
      setError("Unable to run the simulation. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const selected = scenarios.find((item) => item.id === id)!;
  return (
    <div className="lab">
      <div className="pageHead">
        <div>
          <h1>Policy lab</h1>
          <p>
            Replay a sample case against policy V2 using a simulated payment
            provider.
          </p>
        </div>
      </div>
      <div className="labLayout">
        <section className="panel labSetup">
          <label htmlFor="scenario">Test case</label>
          <select
            id="scenario"
            disabled={busy}
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setResult(null);
            }}
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} · {s.name}
              </option>
            ))}
          </select>
          <div className="labAmount">
            <small>Disputed amount</small>
            <strong>
              {(selected.amountPaise / 100).toLocaleString("en-IN", {
                style: "currency",
                currency: "INR",
              })}
            </strong>
          </div>
          <dl className="labFacts">
            {Object.entries({
              Gateway: selected.gateway,
              Order: selected.order,
              Authentication: selected.auth,
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <button className="labRun" disabled={busy} onClick={run}>
            {busy ? <><Spinner size={16} /> Checking evidence…</> : <>Run investigation →</>}
          </button>
        </section>
        <section className="panel labOutput" aria-live="polite">
          <h2>Investigation results</h2>
          {error && <p role="alert">{error}</p>}
          {!result && !error && (
            busy ? (
              <div className="labBusy">
                <Spinner size={28} />
                <p>Checking evidence…</p>
              </div>
            ) : (
              <div className="labIdle">
                <span aria-hidden="true">◇</span>
                <p>Run this case to see the policy decision and tool results.</p>
              </div>
            )
          )}
          {result && (
            <>
              <div className="labDecision">
                <span
                  className={
                    "badge " +
                    { AUTO: "green", STOP: "red", APPROVAL: "amber" }[
                      result.decision.gate
                    ]
                  }
                >
                  {result.decision.gate}
                </span>
                <h3>{result.outcome}</h3>
              </div>
              <ul className="ruleList">
                {result.decision.rules.map((rule) => (
                  <li key={rule}>
                    <code>{rule}</code>
                    {catalog[rule].name}
                  </li>
                ))}
              </ul>
              <h3>Tool results</h3>
              <ol className="toolTrace">
                {result.trace.map((step) => (
                  <li key={step.tool}>
                    <code>{step.tool}</code>
                    <b>{step.result}</b>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
