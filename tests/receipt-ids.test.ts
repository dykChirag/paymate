import { expect, it } from "vitest";
import { parseReceiptIds, unwrapModelJson } from "../apps/customer/lib/tools/receipt-ids";

it("keeps labeled receipt ids and drops a card number", () => {
  const parsed = parseReceiptIds({
    transactionIdOrUtr: "UTR429184726153",
    orderId: "4111111111111111",
  });
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.value.transactionIdOrUtr).toBe("UTR429184726153");
  expect(parsed.value.orderId).toBeNull();
});

it("rejects an Aadhaar field and unwraps a fenced JSON reply", () => {
  expect(parseReceiptIds({ transactionIdOrUtr: null, orderId: null, aadhaar: "123412341234" }).ok).toBe(false);
  const raw = unwrapModelJson('```json\n{"transactionIdOrUtr":null,"orderId":"SWG-20491"}\n```');
  const parsed = parseReceiptIds(raw);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.value.orderId).toBe("SWG-20491");
  expect(parsed.value.transactionIdOrUtr).toBeNull();
});
