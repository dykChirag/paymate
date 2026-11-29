import { expect, it } from "vitest";
import { parseComplaintSubmission } from "../apps/customer/lib/tools/complaint-submission";

const complaint = {
  fullName: "Prathamesh Patel",
  email: "prathamesh.patel@gmail.com",
  mobileNumber: "8421779259",
  complaintCategory: "payment_failed",
  complaintType: "gateway_timeout",
  merchantOrPlatform: "Swiggy",
  paymentGateway: "phonepe",
  paymentMethod: "upi",
  transactionAmount: "499",
  transactionDate: "2026-11-20",
  complaintDescription: "The payment failed after a gateway timeout.",
  screenshotName: "payment.png",
  dataProcessingConsent: "yes",
};

it("accepts a reviewed complaint and normalizes the amount", () => {
  const parsed = parseComplaintSubmission(complaint);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.value.transactionAmount).toBe(499);
  expect(parsed.value.email).toBe("prathamesh.patel@gmail.com");
  expect(parsed.value.dataProcessingConsent).toBe(true);
});

it("rejects a complaint type that does not match the category", () => {
  const parsed = parseComplaintSubmission({ ...complaint, complaintType: "overcharged" });
  expect(parsed).toEqual({ ok: false, error: "complaintType does not match complaintCategory" });
});
