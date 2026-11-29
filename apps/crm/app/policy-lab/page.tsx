"use client";
import { useState } from "react";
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
  return (
    <section className="panel" style={{ maxWidth: 760 }}>
      <h1>Policy lab</h1>
      <p>Replay a sample case against policy V2 using a simulated payment provider.</p>
      <label>
        Test case
        <select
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
      </label>
      <button className="primary" disabled={busy} onClick={run}>
        {busy ? "Checking evidence…" : "Run investigation"}
      </button>
      <section aria-live="polite">
        {error && <p>{error}</p>}
        {result && (
          <>
            <h2>{result.outcome}</h2>
            <p>
              Refund gate · <b>{result.decision.gate}</b>
            </p>
            <ul>
              {result.decision.rules.map((rule) => (
                <li key={rule}>
                  {rule} · {catalog[rule].name}
                </li>
              ))}
            </ul>
            <h3>Tool results</h3>
            <ol>
              {result.trace.map((step) => (
                <li key={step.tool}>
                  <code>{step.tool}</code> · {step.result}
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </section>
  );
}
