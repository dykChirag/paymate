"use client";
import { useState } from "react";
import Link from "next/link";
import scenarios from "../../lib/agent/scenarios.json";
import catalog from "../../lib/agent/policy-catalog.json";
import type { replay } from "../../lib/agent/replay";
export default function Lab() {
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
    <main className="policyLab">
      <Link href="/">← Customer portal</Link>
      <h1>Complaint investigation lab</h1>
      <p>
        Replay a sample case against policy V2 using a simulated payment
        provider.
      </p>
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
              {result.decision.rules.map((k) => (
                <li key={k}>
                  {k} · {catalog[k].name}
                </li>
              ))}
            </ul>
            <h3>Tool results</h3>
            <ol>
              {result.trace.map((t) => (
                <li key={t.tool}>
                  <code>{t.tool}</code> · {t.result}
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </main>
  );
}
