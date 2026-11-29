"use server";

import { headers } from "next/headers";
import type { VoiceFillFields } from "../lib/complaint-form";
import { loadRootEnv } from "../lib/load-root-env";
import { POST as fillForm } from "./api/form-fill/route";
import { POST as startSession } from "./api/voice/session/route";

export type FillResult =
  | { ok: true; fields: VoiceFillFields }
  | { ok: false; error: string };

export type SpokenSession =
  | {
      ok: true;
      greetingAudioBase64: string | null;
      greetingAudioError: string | null;
      token: string | null;
      modelId: string | null;
      websocketUrl: string | null;
    }
  | { ok: false; error: string };

async function authorizedRequest(path: string, body: unknown, extra?: HeadersInit) {
  loadRootEnv();
  const secret = process.env.VOICE_API_SECRET?.trim();
  if (!secret) return null;
  const incoming = await headers();
  const headerBag = new Headers(extra);
  headerBag.set("authorization", `Bearer ${secret}`);
  headerBag.set("content-type", "application/json");
  const forwarded = incoming.get("x-forwarded-for");
  const realIp = incoming.get("x-real-ip");
  if (forwarded) headerBag.set("x-forwarded-for", forwarded);
  else if (realIp) headerBag.set("x-real-ip", realIp);
  return new Request(`http://paymate.local${path}`, {
    method: "POST",
    headers: headerBag,
    body: JSON.stringify(body),
  });
}

/** Greeting audio plus a single-use speech token. The voice secret stays on the server. */
export async function startSpokenSession(): Promise<SpokenSession> {
  try {
    const request = await authorizedRequest("/api/voice/session", { mode: "voice" });
    if (!request) return { ok: false, error: "Voice is not configured." };
    const response = await startSession(request);
    const session = (await response.json()) as {
      greetingAudioBase64?: string;
      greetingAudioError?: string;
      token?: string;
      modelId?: string;
      websocketUrl?: string;
      error?: string;
    };
    if (!response.ok) return { ok: false, error: session.error ?? "Could not start voice." };
    return {
      ok: true,
      greetingAudioBase64: session.greetingAudioBase64 ?? null,
      greetingAudioError: session.greetingAudioError ?? null,
      token: session.token ?? null,
      modelId: session.modelId ?? null,
      websocketUrl: session.websocketUrl ?? null,
    };
  } catch (err) {
    console.error("[spoken-session]", err instanceof Error ? err.message : "failed");
    return { ok: false, error: "Could not start voice." };
  }
}

/**
 * Runs the voice-session and form-fill route handlers for this page.
 * The voice secret stays on the server. Text mode only issues a grant;
 * it does not call ElevenLabs. Order ID and transaction ID are never returned.
 */
export async function fillComplaintFromTranscript(transcript: string): Promise<FillResult> {
  const text = transcript.trim();
  if (!text) return { ok: false, error: "Describe the complaint first." };
  if (text.length > 8_000) return { ok: false, error: "That description is too long." };

  try {
    const sessionRequest = await authorizedRequest("/api/voice/session", { mode: "text" });
    if (!sessionRequest) return { ok: false, error: "Form fill is not configured." };
    const sessionResponse = await startSession(sessionRequest);
    const session = (await sessionResponse.json()) as {
      formFillGrant?: string;
      error?: string;
    };
    if (!sessionResponse.ok || !session.formFillGrant) {
      return { ok: false, error: session.error ?? "Could not start form fill." };
    }

    const fillRequest = await authorizedRequest(
      "/api/form-fill",
      { transcript: text },
      { "x-form-fill-grant": session.formFillGrant },
    );
    if (!fillRequest) return { ok: false, error: "Form fill is not configured." };
    const fillResponse = await fillForm(fillRequest);
    const fill = (await fillResponse.json()) as {
      fields?: VoiceFillFields;
      error?: string;
    };
    if (!fillResponse.ok || !fill.fields) {
      return { ok: false, error: fill.error ?? "Form fill failed." };
    }
    if (!Object.values(fill.fields).some((value) => value !== null && value !== "")) {
      return { ok: false, error: "No complaint details were found in that description." };
    }
    return { ok: true, fields: fill.fields };
  } catch (err) {
    console.error("[fill-form]", err instanceof Error ? err.message : "failed");
    return { ok: false, error: "Form fill failed." };
  }
}
