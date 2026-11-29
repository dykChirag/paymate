"use client";

import type { Draft } from "./voice-draft";
import { flushSync } from "react-dom";
import { type RefObject, useImperativeHandle, useRef, useState } from "react";

const common = [
  "Failed transaction",
  "Pending payment",
  "Duplicate payment",
  "Refund not received",
];
const categories: Record<string, string[]> = {
  "Banking and UPI": [...common, "Unauthorized transaction report"],
  "Online shopping": [
    ...common,
    "Payment deducted but order failed",
    "Cancelled order refund",
  ],
  "Food delivery": [
    ...common,
    "Payment deducted but order failed",
    "Cancelled order refund",
  ],
  "Travel and booking": [
    ...common,
    "Payment deducted but order failed",
    "Cancelled order refund",
  ],
  "Recharge and bill payments": [
    ...common,
    "Payment deducted but order failed",
  ],
  Subscriptions: [...common, "Unauthorized transaction report"],
  "Other payment-related issues": [
    ...common,
    "Unauthorized transaction report",
  ],
};
const titles = [
  "Contact & complaint",
  "Payment details",
  "Description & evidence",
  "Review complaint",
];

export default function Intake({
  applyRef,
}: {
  applyRef: RefObject<((draft: Draft) => void) | null>;
}) {
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState("");
  const [summary, setSummary] = useState<[string, string][]>([]);
  const confirmation = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  useImperativeHandle(
    applyRef,
    () => (draft) => {
      const proposed = draft["Complaint category"];
      flushSync(() => {
        if (!category && proposed && categories[proposed])
          setCategory(proposed);
        setStep(0);
      });
      for (const [name, value] of Object.entries(draft)) {
        if (name === "Complaint category") continue;
        const field = form.current?.elements.namedItem(name);
        if (
          (field instanceof HTMLInputElement ||
            field instanceof HTMLSelectElement ||
            field instanceof HTMLTextAreaElement) &&
          !field.value
        )
          field.value = value;
      }
      title.current?.focus();
    },
    [category],
  );
  function navigate(next: number) {
    setStep(next);
    requestAnimationFrame(() => title.current?.focus());
  }
  return (
    <section className="card" id="intake" aria-labelledby="formTitle">
      <div className="progress">
        {titles.map((name, i) => (
          <i key={name} className={i <= step ? "active" : ""} />
        ))}
      </div>
      <small>
        Step {step + 1} of 4 · {titles[step]}
      </small>
      <h2 ref={title} tabIndex={-1} id="formTitle">
        {step === 0 ? "File a complaint" : titles[step]}
      </h2>
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 3) {
            confirmation.current?.showModal();
            return;
          }
          if (step === 2) {
            const entries = Array.from(
              new FormData(e.currentTarget).entries(),
            ).map(([key, value]): [string, string] => [
              key,
              typeof value === "string" ? value : value.name,
            ]);
            setSummary(entries.filter(([, value]) => Boolean(value)));
          }
          navigate(Math.min(3, step + 1));
        }}
      >
        <fieldset hidden={step !== 0} disabled={step !== 0 && step !== 2}>
          <label>
            Full name
            <input
              name="Full name"
              required
              autoComplete="name"
              placeholder="Enter your full name"
            />
          </label>
          <label>
            Email address
            <input
              name="Email address"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
          <label>
            Mobile number <em>(optional)</em>
            <input
              name="Mobile number"
              type="tel"
              autoComplete="tel"
              placeholder="+91"
            />
          </label>
          <label>
            Complaint category
            <select
              name="Complaint category"
              value={category}
              required
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Select category</option>
              {Object.keys(categories).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Complaint type
            <select
              key={category}
              name="Complaint type"
              defaultValue=""
              disabled={!category}
              required
            >
              <option value="">Select complaint type</option>
              {[
                ...(categories[category] ?? []),
                "Other payment-related complaint",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </fieldset>
        <fieldset hidden={step !== 1} disabled={step === 0}>
          <p>Add any details you know.</p>
          <label>
            Merchant or platform
            <input
              list="merchants"
              name="Merchant or platform"
              placeholder="Search or enter a merchant"
            />
          </label>
          <datalist id="merchants">
            {["Amazon", "Flipkart", "Swiggy", "Zomato", "IRCTC"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </datalist>
          {Object.entries({
            "Payment gateway": ["Razorpay", "Paytm", "Cashfree", "Other"],
            "Payment method": [
              "UPI",
              "Credit card",
              "Debit card",
              "Net banking",
              "Wallet",
              "Other",
            ],
          }).map(([name, values]) => (
            <label key={name}>
              {name}
              <select name={name}>
                <option value="">Select an option</option>
                {values.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <div className="pair">
            <label>
              Transaction ID / UTR
              <input name="Transaction ID / UTR" />
            </label>
            <label>
              Order ID
              <input name="Order ID" />
            </label>
            <label>
              Amount (₹)
              <input name="Amount (INR)" type="number" min=".01" step=".01" />
            </label>
            <label>
              Transaction date
              <input name="Transaction date" type="date" />
            </label>
          </div>
        </fieldset>
        <fieldset hidden={step !== 2} disabled={step !== 2}>
          <label>
            Complaint description
            <textarea
              name="Description"
              required
              rows={4}
              placeholder="Describe what happened"
            />
          </label>
          <label>
            Payment screenshot <em>(required)</em>
            <input
              type="file"
              name="Payment screenshot"
              required
              accept="image/*"
              onChange={({ currentTarget }) => {
                const file = currentTarget.files?.[0];
                currentTarget.setCustomValidity(
                  file && !file.type.startsWith("image/")
                    ? "Choose an image of your payment."
                    : "",
                );
              }}
            />
          </label>
          <label className="consent">
            <input
              type="checkbox"
              name="Data processing consent"
              value="Given"
              required
            />
            I consent to the processing of these details for my complaint.
          </label>
        </fieldset>
        {step === 3 && (
          <>
            <p>Review your details before completing this demo complaint.</p>
            <dl>
              {summary.map(([key, value], i) => (
                <div key={i}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <div className="controls">
          {step > 0 && (
            <button type="button" onClick={() => navigate(step - 1)}>
              Back
            </button>
          )}
          {step === 3 && (
            <button className="primary" type="submit">
              Complete complaint
            </button>
          )}
          {step < 3 && (
            <button className="primary" type="submit">
              {step === 2 ? "Review complaint" : "Continue"} →
            </button>
          )}
        </div>
      </form>
      <dialog
        ref={confirmation}
        className="success"
        aria-labelledby="success-title"
      >
        <span aria-hidden="true">✓</span>
        <h2 id="success-title">Complaint completed successfully</h2>
        <p>
          Your demo complaint is complete. The details and screenshot stay in
          this tab.
        </p>
        <button
          className="primary"
          onClick={() => confirmation.current?.close()}
        >
          Done
        </button>
      </dialog>
    </section>
  );
}
