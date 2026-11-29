export type Draft = Record<string, string>;
export function extractComplaint(text: string): Draft {
  const draft: Draft = { Description: text.trim() };
  const amount = text.match(
    /(?:₹|INR|Rs\.?|rupees)\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:rupees|रुपये)/i,
  );
  if (amount)
    draft["Amount (INR)"] = (amount[1] || amount[2]).replaceAll(",", "");
  for (const [field, values] of Object.entries({
    "Merchant or platform": ["Amazon", "Flipkart", "Swiggy", "Zomato", "IRCTC"],
    "Payment method": [
      "UPI",
      "Credit card",
      "Debit card",
      "Net banking",
      "Wallet",
    ],
    "Payment gateway": ["Razorpay", "Paytm", "Cashfree"],
  })) {
    const value = values.find((v) =>
      text.toLowerCase().includes(v.toLowerCase()),
    );
    if (value) draft[field] = value;
  }
  if (/swiggy|zomato|food delivery/i.test(text))
    draft["Complaint category"] = "Food delivery";
  else if (/irctc|booking/i.test(text))
    draft["Complaint category"] = "Travel and booking";
  else if (/order|amazon|flipkart|ऑर्डर/i.test(text))
    draft["Complaint category"] = "Online shopping";
  else if (/upi|bank/i.test(text))
    draft["Complaint category"] = "Banking and UPI";
  if (/order.*(?:not placed|not confirmed|failed|नहीं)/i.test(text))
    draft["Complaint type"] = "Payment deducted but order failed";
  else if (/twice|duplicate|दो बार/i.test(text))
    draft["Complaint type"] = "Duplicate payment";
  else if (
    /refund.*(?:pending|missing|not received)|missing.*refund/i.test(text)
  )
    draft["Complaint type"] = "Refund not received";
  else if (/pending/i.test(text)) draft["Complaint type"] = "Pending payment";
  const utr = text.match(
    /\b(?:utr|transaction id)\s*(?:is\s+|[:#]\s*)?([a-z\d-]*\d[a-z\d-]*)/i,
  );
  if (utr) draft["Transaction ID / UTR"] = utr[1];
  return draft;
}
