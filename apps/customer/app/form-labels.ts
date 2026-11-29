import type { ComplaintCategory } from "../lib/complaint-form";

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  payment_failed: "Payment failed",
  double_charge: "Double charge",
  unauthorized_transaction: "Unauthorized transaction",
  refund_not_received: "Refund not received",
  amount_mismatch: "Amount mismatch",
  other: "Other",
};

export const TYPE_LABELS: Record<string, string> = {
  debit_success_order_failed: "Debit success, order failed",
  gateway_timeout: "Gateway timeout",
  bank_declined: "Bank declined",
  upi_pending: "UPI pending",
  same_order_twice: "Same order charged twice",
  retry_duplicate: "Retry duplicate",
  subscription_duplicate: "Subscription duplicate",
  card_not_present: "Card not present",
  stolen_credentials: "Stolen credentials",
  unknown_merchant: "Unknown merchant",
  merchant_approved_pending: "Merchant approved, refund pending",
  bank_delay: "Bank delay",
  partial_refund_missing: "Partial refund missing",
  overcharged: "Overcharged",
  under_refunded: "Under-refunded",
  currency_conversion: "Currency conversion",
  general_inquiry: "General inquiry",
  other: "Other",
};

export const GATEWAY_LABELS: Record<string, string> = {
  razorpay: "Razorpay",
  payu: "PayU",
  cashfree: "Cashfree",
  phonepe: "PhonePe",
  paytm: "Paytm",
  other: "Other",
};

export const METHOD_LABELS: Record<string, string> = {
  upi: "UPI",
  credit_card: "Credit card",
  debit_card: "Debit card",
  net_banking: "Net banking",
  wallet: "Wallet",
  other: "Other",
};

export const FIELD_LABELS: Record<string, string> = {
  fullName: "Full name",
  email: "Email address",
  mobileNumber: "Mobile number",
  complaintCategory: "Complaint category",
  complaintType: "Complaint type",
  merchantOrPlatform: "Merchant or platform",
  paymentGateway: "Payment gateway",
  paymentMethod: "Payment method",
  transactionIdOrUtr: "Transaction ID / UTR",
  orderId: "Order ID",
  transactionAmount: "Amount (INR)",
  transactionDate: "Transaction date",
  complaintDescription: "Description",
  screenshotName: "Payment screenshot",
  dataProcessingConsent: "Data processing consent",
};

export function displayFieldValue(name: string, value: string): string {
  if (name === "complaintCategory") return CATEGORY_LABELS[value as ComplaintCategory] ?? value;
  if (name === "complaintType") return TYPE_LABELS[value] ?? value;
  if (name === "paymentGateway") return GATEWAY_LABELS[value] ?? value;
  if (name === "paymentMethod") return METHOD_LABELS[value] ?? value;
  if (name === "dataProcessingConsent") return "Given";
  if (name === "transactionAmount") return `₹${value}`;
  return value;
}
