import {
  COMPLAINT_TYPES_BY_CATEGORY,
  type ComplaintCategory,
} from "../complaint-form";

/** Limits and field checks shared by the request JSON and the model JSON. */
export const VOICE_FILL_LIMITS = {
  transcript: 8_000,
  fullName: 80,
  email: 254,
  mobileNumber: 20,
  merchantOrPlatform: 80,
  complaintDescription: 2_000,
  amount: 10_000_000,
} as const;

export function acceptName(value: string): boolean {
  return /^[\p{L}][\p{L}\p{M} .'-]{1,79}$/u.test(value) && /[\p{L}].*[\p{L}]/u.test(value);
}

export function acceptEmail(value: string): boolean {
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value);
}

export function acceptMobile(value: string): string | null {
  const compact = value.replace(/[\s()-]/g, "");
  return /^\+?\d{10,15}$/.test(compact) ? compact : null;
}

export function acceptMerchant(value: string): boolean {
  return /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .&'’-]*$/u.test(value);
}

/** Positive rupees, at most two decimal places, up to the limit. */
export function acceptAmount(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(rounded - value) > 1e-9) return null;
  if (rounded <= 0 || rounded > VOICE_FILL_LIMITS.amount) return null;
  return rounded;
}

/** Real YYYY-MM-DD from 2000-01-01 through today. */
export function acceptDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false;
  }
  return value >= "2000-01-01" && value <= todayIso();
}

/** Complaint type is kept only when it belongs to the category. */
export function acceptComplaintType(
  category: ComplaintCategory | null,
  type: string | null,
): string | null {
  if (!category || !type) return null;
  return COMPLAINT_TYPES_BY_CATEGORY[category].includes(type) ? type : null;
}

export function textHasControlChars(value: string, allowNewlines = false): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code === 9 || (allowNewlines && (code === 10 || code === 13))) continue;
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
