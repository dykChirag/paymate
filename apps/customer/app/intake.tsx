"use client";

import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_TYPES_BY_CATEGORY,
  PAYMENT_GATEWAYS,
  PAYMENT_METHODS,
  type ComplaintCategory,
  type VoiceFillFields,
} from "../lib/complaint-form";
import {
  CATEGORY_LABELS,
  displayFieldValue,
  FIELD_LABELS,
  GATEWAY_LABELS,
  METHOD_LABELS,
  TYPE_LABELS,
} from "./form-labels";
import { flushSync } from "react-dom";
import { type RefObject, useImperativeHandle, useRef, useState } from "react";

const titles = [
  "Contact & complaint",
  "Payment details",
  "Description & evidence",
  "Review complaint",
];

function isCategory(value: string | null): value is ComplaintCategory {
  return (
    !!value && (COMPLAINT_CATEGORIES as readonly string[]).includes(value)
  );
}

export default function Intake({
  applyRef,
}: {
  applyRef: RefObject<((draft: VoiceFillFields) => void) | null>;
}) {
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState("");
  const [filledNotice, setFilledNotice] = useState(false);
  const [summary, setSummary] = useState<[string, string][]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [caseResult,setCaseResult]=useState({id:"",message:""});
  const [emailWarning, setEmailWarning] = useState(false);
  const [receiptNote, setReceiptNote] = useState("");
  const [readingReceipt, setReadingReceipt] = useState(false);
  const confirmation = useRef<HTMLDialogElement>(null);
  const screenshot = useRef<File | null>(null);
  const receiptRun = useRef(0);
  const fromReceipt = useRef({ transactionIdOrUtr: "", orderId: "" });
  const title = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  useImperativeHandle(
    applyRef,
    () => (draft) => {
      const nextCategory = category || (isCategory(draft.complaintCategory) ? draft.complaintCategory : "");
      flushSync(() => {
        if (!category && nextCategory) setCategory(nextCategory);
        setFilledNotice(true);
        setStep(0);
      });
      const typeOptions = isCategory(nextCategory)
        ? COMPLAINT_TYPES_BY_CATEGORY[nextCategory]
        : [];
      const values: Record<string, string> = {};
      if (draft.fullName) values.fullName = draft.fullName;
      if (draft.email) values.email = draft.email;
      if (draft.mobileNumber) values.mobileNumber = draft.mobileNumber;
      if (
        draft.complaintType &&
        (typeOptions as readonly string[]).includes(draft.complaintType)
      ) {
        values.complaintType = draft.complaintType;
      }
      if (draft.merchantOrPlatform) values.merchantOrPlatform = draft.merchantOrPlatform;
      if (
        draft.paymentGateway &&
        (PAYMENT_GATEWAYS as readonly string[]).includes(draft.paymentGateway)
      ) {
        values.paymentGateway = draft.paymentGateway;
      }
      if (
        draft.paymentMethod &&
        (PAYMENT_METHODS as readonly string[]).includes(draft.paymentMethod)
      ) {
        values.paymentMethod = draft.paymentMethod;
      }
      if (
        typeof draft.transactionAmount === "number" &&
        Number.isFinite(draft.transactionAmount)
      ) {
        values.transactionAmount = String(draft.transactionAmount);
      }
      if (draft.transactionDate && /^\d{4}-\d{2}-\d{2}$/.test(draft.transactionDate)) {
        values.transactionDate = draft.transactionDate;
      }
      if (draft.complaintDescription) values.complaintDescription = draft.complaintDescription;
      for (const [name, value] of Object.entries(values)) {
        const field = form.current?.elements.namedItem(name);
        if (
          (field instanceof HTMLInputElement ||
            field instanceof HTMLSelectElement ||
            field instanceof HTMLTextAreaElement) &&
          !field.value
        ) {
          field.value = value;
        }
      }
      if (draft.dataProcessingConsent === true) {
        const box = form.current?.elements.namedItem("dataProcessingConsent");
        if (box instanceof HTMLInputElement && !box.checked) box.checked = true;
      }
      title.current?.focus();
    },
    [category],
  );
  function writeReceiptId(name: "transactionIdOrUtr" | "orderId", value: string | null) {
    const field = form.current?.elements.namedItem(name);
    if (!(field instanceof HTMLInputElement)) return;
    const previous = fromReceipt.current[name];
    if (field.value && field.value !== previous) return;
    const next = value ?? "";
    field.value = next;
    fromReceipt.current[name] = next;
  }
  async function readReceipt(file: File) {
    const run = ++receiptRun.current;
    setReadingReceipt(true);
    setReceiptNote("Reading the order ID and transaction ID from the receipt…");
    try {
      const body = new FormData();
      body.append("screenshot", file);
      const response = await fetch("/api/receipt", { method: "POST", body });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
        transactionIdOrUtr?: string | null;
        orderId?: string | null;
      } | null;
      if (receiptRun.current !== run) return;
      if (!response.ok || !result) {
        setReceiptNote(result?.error ?? "Could not read the receipt. You can type both IDs.");
        return;
      }
      writeReceiptId(
        "transactionIdOrUtr",
        typeof result.transactionIdOrUtr === "string" ? result.transactionIdOrUtr : null,
      );
      writeReceiptId("orderId", typeof result.orderId === "string" ? result.orderId : null);
      const found = Boolean(result.transactionIdOrUtr || result.orderId);
      setReceiptNote(
        found
          ? "Filled the order ID and transaction ID from the receipt. Check them."
          : "No order ID or transaction ID was found. You can type them.",
      );
    } catch {
      if (receiptRun.current !== run) return;
      setReceiptNote("Could not read the receipt. You can type both IDs.");
    } finally {
      if (receiptRun.current === run) setReadingReceipt(false);
    }
  }
  async function saveComplaint() {
    if (!screenshot.current) {
      setSaveError("Choose a payment screenshot.");
      return;
    }
    setSaveError("");
    setSaving(true);
    try {
      const body = new FormData();
      for (const [key, value] of summary) {
        if (key !== "screenshotName") body.append(key, value);
      }
      body.append("screenshot", screenshot.current);
      const response = await fetch("/api/complaints", {
        method: "POST",
        body,
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
        emailSent?: boolean;
        id?: string;
        investigation?: {message:string};
      } | null;
      if (!response.ok) {
        setSaveError(result?.error ?? "Could not save the complaint.");
        return;
      }
      setCaseResult({id:result?.id??"",message:result?.investigation?.message??""});
      setEmailWarning(result?.emailSent === false);
      confirmation.current?.showModal();
    } catch {
      setSaveError("Could not save the complaint.");
    } finally {
      setSaving(false);
    }
  }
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
      {filledNotice && step < 3 && (
        <p className="filledNote">
          Filled from your description. The order ID and transaction ID come from
          your payment screenshot.
        </p>
      )}
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 3) {
            void saveComplaint();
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
              name="fullName"
              required
              autoComplete="name"
              placeholder="Enter your full name"
            />
          </label>
          <label>
            Email address
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
          <label>
            Mobile number <em>(optional)</em>
            <input
              name="mobileNumber"
              type="tel"
              autoComplete="tel"
              placeholder="+91"
            />
          </label>
          <label>
            Complaint category
            <select
              name="complaintCategory"
              value={category}
              required
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Select category</option>
              {COMPLAINT_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {CATEGORY_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Complaint type
            <select
              key={category}
              name="complaintType"
              defaultValue=""
              disabled={!category}
              required
            >
              <option value="">Select complaint type</option>
              {(isCategory(category) ? COMPLAINT_TYPES_BY_CATEGORY[category] : []).map(
                (value) => (
                  <option key={value} value={value}>
                    {TYPE_LABELS[value] ?? value}
                  </option>
                ),
              )}
            </select>
          </label>
        </fieldset>
        <fieldset hidden={step !== 1} disabled={step === 0}>
          <p>Add any details you know.</p>
          <label>
            Merchant or platform
            <input
              list="merchants"
              name="merchantOrPlatform"
              placeholder="Search or enter a merchant"
            />
          </label>
          <datalist id="merchants">
            {["Amazon", "Flipkart", "Swiggy", "Zomato", "IRCTC"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </datalist>
          <label>
            Payment gateway
            <select name="paymentGateway">
              <option value="">Select an option</option>
              {PAYMENT_GATEWAYS.map((value) => (
                <option key={value} value={value}>
                  {GATEWAY_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Payment method
            <select name="paymentMethod">
              <option value="">Select an option</option>
              {PAYMENT_METHODS.map((value) => (
                <option key={value} value={value}>
                  {METHOD_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <div className="pair">
            <label>
              Transaction ID / UTR
              <input name="transactionIdOrUtr" />
            </label>
            <label>
              Order ID
              <input name="orderId" />
            </label>
            <label>
              Amount (₹)
              <input name="transactionAmount" type="number" min=".01" step=".01" />
            </label>
            <label>
              Transaction date
              <input name="transactionDate" type="date" />
            </label>
          </div>
        </fieldset>
        <fieldset hidden={step !== 2} disabled={step !== 2}>
          <label>
            Complaint description
            <textarea
              name="complaintDescription"
              required
              rows={4}
              placeholder="Describe what happened"
            />
          </label>
          <label>
            Payment screenshot <em>(required)</em>
            <input
              type="file"
              name="screenshotName"
              required
              accept="image/*"
              onChange={({ currentTarget }) => {
                const file = currentTarget.files?.[0] ?? null;
                screenshot.current = file;
                currentTarget.setCustomValidity(
                  file && !file.type.startsWith("image/")
                    ? "Choose an image of your payment."
                    : "",
                );
                if (!file || !file.type.startsWith("image/")) {
                  receiptRun.current += 1;
                  setReadingReceipt(false);
                  setReceiptNote("");
                  return;
                }
                void readReceipt(file);
              }}
            />
          </label>
          {receiptNote && <p className="filledNote">{receiptNote}</p>}
          <label className="consent">
            <input
              type="checkbox"
              name="dataProcessingConsent"
              value="yes"
              required
            />
            I consent to the processing of these details for my complaint.
          </label>
        </fieldset>
        {step === 3 && (
          <>
            <p>Review your details. Completing this saves the complaint and emails you.</p>
            {saveError && <p className="saveError">{saveError}</p>}
            <dl>
              {summary.map(([key, value], i) => (
                <div key={i}>
                  <dt>{FIELD_LABELS[key] ?? key}</dt>
                  <dd>{displayFieldValue(key, value)}</dd>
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
            <button className="primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Complete complaint"}
            </button>
          )}
          {step < 3 && (
            <button className="primary" type="submit" disabled={step === 2 && readingReceipt}>
              {step === 2 && readingReceipt
                ? "Reading receipt…"
                : step === 2
                  ? "Review complaint"
                  : "Continue"}{" "}
              →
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
        <h2 id="success-title">Complaint received</h2>
        <p>{caseResult.message}</p>
        <small>Case reference · {caseResult.id}</small>
        <p>
          {emailWarning
            ? "We saved your complaint. The confirmation email could not be sent."
            : "We got your complaint. We will act fast. A confirmation is on its way to your email."}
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
