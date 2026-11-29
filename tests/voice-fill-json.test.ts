import { expect, it } from "vitest";
import { FORM_FILL_SAMPLE } from "../apps/customer/lib/openapi";
import { VOICE_FILL_FIELD_KEYS } from "../apps/customer/lib/complaint-form";
import { parseFormFillBody, parseVoiceFillOutput } from "../apps/customer/lib/tools/voice-fill-json";

const model = {
  fullName: "Priya Sharma",
  email: "priya.sharma@example.com",
  mobileNumber: "9876543210",
  complaintCategory: "payment_failed",
  complaintType: "gateway_timeout",
  merchantOrPlatform: "Swiggy",
  paymentGateway: "phonepe",
  paymentMethod: "upi",
  transactionAmount: 499,
  transactionDate: "2026-11-20",
  complaintDescription: "The payment stayed pending and the order did not confirm.",
  dataProcessingConsent: true,
};

it("accepts the documented form-fill sample", () => {
  const parsed = parseFormFillBody(FORM_FILL_SAMPLE);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.value.hints?.fullName).toBe("Priya Sharma");
  expect(parsed.value.hints?.email).toBe("priya.sharma@example.com");
});

it("rejects request fields the voice API must not accept", () => {
  expect(parseFormFillBody({ transcript: "The payment failed after a gateway timeout.", orderId: "A1" })).toEqual({
    ok: false,
    error: "Unexpected field: orderId",
  });
  expect(
    parseFormFillBody({
      transcript: "The payment failed after a gateway timeout.",
      hints: { transactionIdOrUtr: "UTR1" },
    }),
  ).toEqual({ ok: false, error: "hints.transactionIdOrUtr is not allowed" });
  expect(
    parseFormFillBody({
      transcript: "The payment failed after a gateway timeout.",
      hints: { email: "not-an-email" },
    }),
  ).toEqual({ ok: false, error: "hints.email is invalid" });
  expect(
    parseFormFillBody({
      transcript: "The payment failed after a gateway timeout.",
      hints: { complaintCategory: "double_charge", complaintType: "gateway_timeout" },
    }),
  ).toEqual({ ok: false, error: "hints.complaintType does not match complaintCategory" });
});

it("keeps a valid model object and drops values that break field rules", () => {
  const parsed = parseVoiceFillOutput({
    ...model,
    email: "not-an-email",
    complaintType: "same_order_twice",
    transactionAmount: -5,
    transactionDate: "2026-02-31",
    mobileNumber: "+91 98765 43210",
  });
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.value.fullName).toBe("Priya Sharma");
  expect(parsed.value.email).toBeNull();
  expect(parsed.value.complaintCategory).toBe("payment_failed");
  expect(parsed.value.complaintType).toBeNull();
  expect(parsed.value.transactionAmount).toBeNull();
  expect(parsed.value.transactionDate).toBeNull();
  expect(parsed.value.mobileNumber).toBe("+919876543210");
});

it("rejects model JSON that is not the voice-fill object", () => {
  const { fullName, ...missingName } = model;
  expect(parseVoiceFillOutput(missingName).ok).toBe(false);
  expect(parseVoiceFillOutput({ ...model, orderId: "A1" }).ok).toBe(false);
  expect(parseVoiceFillOutput({ ...model, email: 12 }).ok).toBe(false);
  expect(Object.keys(model)).toEqual([...VOICE_FILL_FIELD_KEYS]);
  expect(fullName).toBe("Priya Sharma");
});
