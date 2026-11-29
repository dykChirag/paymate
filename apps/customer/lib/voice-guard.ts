import { randomBytes, timingSafeEqual } from "node:crypto";
import { loadRootEnv } from "./load-root-env";

/**
 * Gate for the voice session and form-fill routes.
 * The ElevenLabs API key never passes through here — callers present
 * VOICE_API_SECRET, then a one-time grant ties form-fill to a voice session.
 */

const FAILURE_MAX = 30;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const GRANT_TTL_MS = 15 * 60 * 1000;

const successHits = new Map<string, number[]>();
const failureHits = new Map<string, number[]>();
const grants = new Map<string, number>();

export function resetVoiceGuardState(): void {
  successHits.clear();
  failureHits.clear();
  grants.clear();
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

function bearerToken(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
    if (match?.[1]) return match[1];
  }
  const header = request.headers.get("x-voice-token")?.trim();
  return header || null;
}

function sameSecret(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function pruneAndCount(bucket: number[], now: number, windowMs: number): number {
  const fresh = bucket.filter((stamp) => now - stamp < windowMs);
  bucket.length = 0;
  bucket.push(...fresh);
  return fresh.length;
}

export type VoiceGuardResult =
  | { ok: true; limit: number; remaining: number }
  | { ok: false; status: 401 | 429 | 503; error: string; retryAfter?: number };

export function guardVoiceApi(request: Request, scope: string): VoiceGuardResult {
  loadRootEnv();
  const secret = process.env.VOICE_API_SECRET?.trim();
  if (!secret) {
    return { ok: false, status: 503, error: "VOICE_API_SECRET is not set" };
  }

  const ip = clientIp(request);
  const now = Date.now();
  const failBucket = failureHits.get(ip) ?? [];
  failureHits.set(ip, failBucket);
  const failures = pruneAndCount(failBucket, now, FAILURE_WINDOW_MS);
  if (failures >= FAILURE_MAX) {
    const retryAfter = Math.max(
      1,
      Math.ceil((failBucket[0]! + FAILURE_WINDOW_MS - now) / 1000),
    );
    return { ok: false, status: 429, error: "Too many requests", retryAfter };
  }

  const provided = bearerToken(request);
  if (!provided || !sameSecret(provided, secret)) {
    failBucket.push(now);
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const maxRaw = Number(process.env.VOICE_RATE_LIMIT_MAX ?? 10);
  const windowRaw = Number(process.env.VOICE_RATE_LIMIT_WINDOW_MS ?? 60_000);
  const limit = Number.isFinite(maxRaw) && maxRaw >= 1 ? Math.floor(maxRaw) : 10;
  const windowMs =
    Number.isFinite(windowRaw) && windowRaw >= 1000 ? Math.floor(windowRaw) : 60_000;

  const bucket = successHits.get(`${scope}:${ip}`) ?? [];
  successHits.set(`${scope}:${ip}`, bucket);
  const used = pruneAndCount(bucket, now, windowMs);
  if (used >= limit) {
    const retryAfter = Math.max(1, Math.ceil((bucket[0]! + windowMs - now) / 1000));
    return { ok: false, status: 429, error: "Too many requests", retryAfter };
  }

  bucket.push(now);
  return { ok: true, limit, remaining: limit - used - 1 };
}

/** Reusable until expiry. Issued only by the voice session route. */
export function issueFormFillGrant(): { grant: string; expiresInSeconds: number } {
  const grant = randomBytes(32).toString("base64url");
  grants.set(grant, Date.now() + GRANT_TTL_MS);
  if (grants.size > 5000) {
    const now = Date.now();
    for (const [key, expiresAt] of grants) {
      if (expiresAt <= now) grants.delete(key);
    }
  }
  return { grant, expiresInSeconds: Math.floor(GRANT_TTL_MS / 1000) };
}

export function formFillGrantValid(grant: string | null): boolean {
  if (!grant || grant.length > 200) return false;
  const expiresAt = grants.get(grant);
  if (!expiresAt || expiresAt <= Date.now()) {
    if (expiresAt) grants.delete(grant);
    return false;
  }
  return true;
}

export function voiceGuardHeaders(result: Extract<VoiceGuardResult, { ok: true }>): Headers {
  const headers = new Headers();
  headers.set("Cache-Control", "no-store");
  headers.set("X-RateLimit-Limit", String(result.limit));
  headers.set("X-RateLimit-Remaining", String(result.remaining));
  return headers;
}

export function voiceGuardDenied(result: Extract<VoiceGuardResult, { ok: false }>): {
  body: { error: string };
  status: number;
  headers: Headers;
} {
  const headers = new Headers();
  headers.set("Cache-Control", "no-store");
  if (result.retryAfter) headers.set("Retry-After", String(result.retryAfter));
  return { body: { error: result.error }, status: result.status, headers };
}
