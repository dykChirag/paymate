import { afterEach, beforeEach, expect, it } from "vitest";
import {
  formFillGrantValid,
  guardVoiceApi,
  issueFormFillGrant,
  resetVoiceGuardState,
} from "../apps/customer/lib/voice-guard";

const SECRET = "test-voice-secret";

function call(secret?: string, ip = "203.0.113.10") {
  const headers = new Headers({ "x-forwarded-for": ip });
  if (secret) headers.set("authorization", `Bearer ${secret}`);
  return guardVoiceApi(new Request("http://localhost/api/voice/session", { headers }), "voice-session");
}

beforeEach(() => {
  resetVoiceGuardState();
  process.env.VOICE_API_SECRET = SECRET;
  process.env.VOICE_RATE_LIMIT_MAX = "2";
  process.env.VOICE_RATE_LIMIT_WINDOW_MS = "60000";
});

afterEach(() => {
  delete process.env.VOICE_API_SECRET;
  delete process.env.VOICE_RATE_LIMIT_MAX;
  delete process.env.VOICE_RATE_LIMIT_WINDOW_MS;
});

it("rejects callers when the voice secret is unset", () => {
  delete process.env.VOICE_API_SECRET;
  const result = call(SECRET);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.status).toBe(503);
});

it("rejects a missing or wrong secret", () => {
  expect(call().ok).toBe(false);
  const wrong = call("other-secret");
  expect(wrong.ok).toBe(false);
  if (!wrong.ok) expect(wrong.status).toBe(401);
});

it("rate-limits an authorized caller", () => {
  expect(call(SECRET).ok).toBe(true);
  expect(call(SECRET).ok).toBe(true);
  const blocked = call(SECRET);
  expect(blocked.ok).toBe(false);
  if (!blocked.ok) {
    expect(blocked.status).toBe(429);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  }
});

it("issues a form-fill grant that form-fill can check", () => {
  const { grant, expiresInSeconds } = issueFormFillGrant();
  expect(expiresInSeconds).toBe(900);
  expect(formFillGrantValid(grant)).toBe(true);
  expect(formFillGrantValid(null)).toBe(false);
  expect(formFillGrantValid("not-a-grant")).toBe(false);
});
