const KEYS = new Set(["transactionIdOrUtr", "orderId"]);

export type ReceiptIds = {
  transactionIdOrUtr: string | null;
  orderId: string | null;
};

/** Model JSON from a payment receipt. Only the two labeled IDs are kept. */
export function parseReceiptIds(input: unknown): { ok: true; value: ReceiptIds } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "Receipt JSON must be an object" };
  }
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (!KEYS.has(key)) return { ok: false, error: `Unexpected field: ${key}` };
  }
  for (const key of KEYS) {
    if (!Object.prototype.hasOwnProperty.call(body, key)) {
      return { ok: false, error: `Receipt JSON is missing ${key}` };
    }
  }

  const transactionIdOrUtr = readId(body.transactionIdOrUtr);
  if (transactionIdOrUtr === "invalid") return { ok: false, error: "transactionIdOrUtr has the wrong type" };
  const orderId = readId(body.orderId);
  if (orderId === "invalid") return { ok: false, error: "orderId has the wrong type" };
  return { ok: true, value: { transactionIdOrUtr, orderId } };
}

export function unwrapModelJson(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(trimmed) as unknown;
}

function readId(value: unknown): string | null | "invalid" {
  if (value === null) return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length < 6 || trimmed.length > 64) return null;
  if (!/^[\p{L}\p{N} ._/:-]+$/u.test(trimmed)) return null;
  if (/^\d{13,19}$/.test(trimmed)) return null;
  return trimmed;
}
