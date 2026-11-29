export const statuses = [
  "Created",
  "Investigating",
  "Awaiting customer",
  "Awaiting approval",
  "Refund initiated",
  "Pending verification",
  "Resolved",
  "Escalated",
  "Rejected",
  "Blocked",
];
export const categories = [
  "Banking & UPI",
  "Online shopping",
  "Recharge & bills",
  "Food delivery",
  "Travel & others",
];
export const money = (n: number | string | null | undefined) =>
  n === null || n === undefined || n === ""
    ? "—"
    : "₹" +
      Number(n).toLocaleString("en-IN", {
        maximumFractionDigits: 2,
      });
const people = [
  "Aarav Sharma",
  "Neha Shah",
  "Rohan Patil",
  "Priya Singh",
  "Meera Nair",
  "Kabir Mehta",
  "Ananya Rao",
  "Ishan Joshi",
  "Diya Kapoor",
  "Dev Kulkarni",
  "Sara Thomas",
  "Arjun Das",
  "Aditi Verma",
  "Karan Roy",
  "Nisha Iyer",
  "Vikram Jain",
];
const merchants = ["PhonePe", "Amazon", "Airtel", "Swiggy", "IRCTC"];
export const cases = Array.from({ length: 64 }, (_, i) => {
  const person = i % people.length,
    cat = i === 0 ? 1 : (i * 7 + Math.floor(i / 5)) % 5;
  const status =
    i === 0 || i === 3 || i === 14
      ? "Awaiting approval"
      : i === 1 || i % 3 === 0
        ? "Resolved"
        : statuses[[1, 2, 4, 5, 7, 8, 0][i % 7]];
  const amount =
    i === 0
      ? 15000
      : i === 3
        ? 8499
        : i === 14
          ? 6299
          : 299 + ((i * 173) % 4500);
  const day = 29 - [9,17,27,33,40,45,49,52,54,56,58,60,62,64].findIndex(end => i < end);
  const date = "2026-11-" + day;
  const issue = [
    "Duplicate payment",
    "Payment deducted, order failed",
    "Recharge pending",
    "Refund delayed",
    "Booking failed",
  ][cat];
  return {
    id: "CMP-" + (1042 - i),
    uid: "USR-" + String(24 + person).padStart(4, "0"),
    name: people[person],
    email: people[person].toLowerCase().replace(" ", ".") + "@example.com",
    category: categories[cat],
    issue,
    merchant: merchants[cat],
    amount,
    priority:
      i === 0
        ? "Critical"
        : amount > 5000
          ? "High"
          : i % 4 === 0
            ? "Low"
            : "Medium",
    status,
    owner: i % 4 === 0 ? "Maya Shah" : "Paymate AI",
    date,
    resolutionMinutes: status === "Resolved" ? 1 + (i * 7 % 46) / 10 : 0,
    updated: date + " 16:" + String(59 - (i % 60)).padStart(2, "0"),
    gateway: ["Razorpay", "Paytm", "Cashfree"][i % 3],
    method: ["UPI", "Debit card", "Credit card"][i % 3],
    tx: "PAY-" + (91024 + i),
    utr: String(629900100000 + i),
    order: "ORD-" + (6215 + i),
    payment: "Captured",
    orderState: cat === 1 || cat === 4 ? "Failed" : "Confirmed",
    refund:
      status === "Resolved"
        ? "Verified"
        : status === "Pending verification" || status === "Refund initiated"
          ? "Pending"
          : "Not initiated",
    resolution: status === "Resolved" ? (i % 5 === 0 ? "Human" : "AI") : "Open",
    notes: "",
    verified: person % 7 !== 4,
    phone: "+91 •••••• " + String(1024 + person),
    wait: 12 + i * 2,
  };
});
export type Case = (typeof cases)[number];
export const initialEvents = cases.map((c, i) => ({
  id: "EVT-" + (8800 - i),
  type: ["Complaint", "Agent", "Payment", "Policy", "User"][i % 5],
  actor: ["Customer", "Paymate AI", "System", "System", "Maya Shah"][i % 5],
  description: [
    "Complaint received",
    "Payment lookup completed",
    "Payment captured",
    "Refund policy evaluated",
    "Employee reviewed case",
  ][i % 5],
  caseId: c.id,
  source: ["Customer portal", "Agent", "Gateway", "Policy engine", "CRM"][
    i % 5
  ],
  severity: i % 13 === 5 ? "Warning" : "Info",
  time: c.updated,
  metadata: c.tx,
}));
export const actions = cases.map((c, i) => {
  const tool =
    c.status === "Awaiting approval"
      ? "refund_approval"
      : [
          "lookup_payment",
          "initiate_refund",
          "lookup_order",
          "notify_customer",
        ][i % 4];
  const status =
    tool === "refund_approval"
      ? "Blocked"
      : i % 13 === 5
        ? "Failed"
        : i % 11 === 2
          ? "Running"
          : "Completed";
  return {
    id: "ACT-" + (4700 - i),
    caseId: c.id,
    tool,
    category:
      tool === "refund_approval"
        ? "Approval"
        : tool === "initiate_refund"
          ? "Write"
          : tool === "notify_customer"
            ? "Notification"
            : "Read",
    target:
      tool === "lookup_order"
        ? "Order service"
        : tool === "refund_approval"
          ? "Policy engine"
          : tool === "notify_customer"
            ? "Notifications"
            : c.gateway,
    risk:
      tool === "refund_approval"
        ? "High"
        : tool === "initiate_refund"
          ? "Medium"
          : "Low",
    policy: tool === "refund_approval" ? "Approval required" : "Allowed",
    status,
    duration:
      status === "Blocked"
        ? "Waiting"
        : (0.6 + (i % 4) * 0.3).toFixed(1) + " s",
    time: c.updated,
  };
});
export type Action = (typeof actions)[number];
export type EventRow = (typeof initialEvents)[number];
export const initials = (s: string) =>
  s
    .split(" ")
    .map((v) => v[0])
    .join("");

