import OpenAI from "openai";

/**
 * Groq via OpenAI-compatible client.
 * @see https://console.groq.com/docs/openai
 */
export function createGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not set");
  }

  return new OpenAI({
    apiKey,
    baseURL: process.env.GROQ_BASE_URL ?? "https://api.groq.com/openai/v1",
  });
}

export function getGroqModel() {
  return process.env.GROQ_MODEL ?? "openai/gpt-oss-20b";
}

/** Vision model used to read a payment receipt. Not used for voice form-fill. */
export function getGroqVisionModel() {
  return process.env.GROQ_VISION_MODEL ?? "qwen/qwen3.8-27b";
}
