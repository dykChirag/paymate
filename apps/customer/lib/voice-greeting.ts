/**
 * Spoken at the start of a voice session, before the microphone opens.
 * Order ID and transaction ID are not taken from speech. They are read from the payment screenshot.
 */
export const VOICE_SESSION_GREETING =
  "Please give me these details, and I will fill the form for you. " +
  "Tell me your full name, email address, mobile number, complaint category, complaint type, " +
  "merchant or platform, payment gateway, payment method, transaction amount, transaction date, " +
  "and a short description of what happened. " +
  "I will not fill the order ID or the transaction ID from what you say. " +
  "I will read those from your payment screenshot. Please check them.";
