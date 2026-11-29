import { expect, it } from "vitest";
import { CATEGORY_LABELS, GATEWAY_LABELS, METHOD_LABELS, TYPE_LABELS } from "../apps/customer/app/form-labels";
import { toCrmCase } from "../apps/crm/lib/sync-customer-complaints";

it("maps a customer complaint onto the CRM case the workspace lists", () => {
  const item = toCrmCase({
    id: "6f0c2a40-7c0e-4a1b-9d2e-1a2b3c4d5e6f",
    full_name: "Priya Sharma",
    email: "Priya.Sharma@Example.com",
    mobile_number: "9876543210",
    complaint_category: "payment_failed",
    complaint_type: "gateway_timeout",
    merchant_or_platform: "Swiggy",
    payment_gateway: "phonepe",
    payment_method: "upi",
    transaction_id_or_utr: "429184726153",
    order_id: "SWG-20491837",
    transaction_amount: "499.00",
    complaint_description: "The payment failed after a gateway timeout.",
    created_at: "2026-11-20T14:12:00.000Z",
    investigation: {
      message: "Your case is open for ownership and payment verification.",
      queue: "Payments operations",
      track: "payment_reconciliation",
    },
  });
  expect(item.email).toBe("priya.sharma@example.com");
  expect(item.category).toBe(CATEGORY_LABELS.payment_failed);
  expect(item.issue).toBe("The payment failed after a gateway timeout.");
  expect(item.merchant).toBe("Swiggy");
  expect(item.amount).toBe(499);
  expect(item.gateway).toBe(GATEWAY_LABELS.phonepe);
  expect(item.method).toBe(METHOD_LABELS.upi);
  expect(item.utr).toBe("429184726153");
  expect(item.orderId).toBe("SWG-20491837");
  expect(item.status).toBe("Investigating");
  expect(item.owner).toBe("Paymate AI");
  expect(item.notes).toContain(TYPE_LABELS.gateway_timeout);
  expect(item.notes).toContain("Payments operations");
  expect(item.id).toBe("6f0c2a40-7c0e-4a1b-9d2e-1a2b3c4d5e6f");
});
