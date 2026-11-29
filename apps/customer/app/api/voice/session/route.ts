import { NextResponse } from "next/server";
import { guardResponse } from "../../../../lib/guard-response";
import {
  createRealtimeScribeToken,
  getSttModel,
  getVoiceId,
  synthesizeSpeech,
} from "../../../../lib/elevenlabs";
import { VOICE_SESSION_GREETING } from "../../../../lib/voice-greeting";
import {
  guardVoiceApi,
  issueFormFillGrant,
  voiceGuardHeaders,
} from "../../../../lib/voice-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Starts live speech-to-text. This route does not stream microphone audio.
 * For mode "voice" it first speaks VOICE_SESSION_GREETING with ElevenLabs
 * text-to-speech. Play greetingAudioBase64, then open the microphone socket.
 * It checks the voice secret, rate-limits, and returns a single-use ElevenLabs
 * token. The browser then opens:
 *
 * wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=MODEL&token=TOKEN
 *
 * Committed transcript text is sent to POST /api/form-fill with the same
 * secret and the formFillGrant from this response.
 *
 * mode "text" skips ElevenLabs and only issues a form-fill grant (typed fallback).
 */

type SessionBody = {
  mode?: "voice" | "text";
};

export async function POST(request: Request) {
  const access = guardVoiceApi(request, "voice-session");
  if (!access.ok) return guardResponse(access);

  let mode: "voice" | "text" = "voice";
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const body = (await request.json()) as SessionBody;
      if (body.mode === "text") mode = "text";
      else if (body.mode && body.mode !== "voice") {
        return NextResponse.json(
          { error: "mode must be voice or text" },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const headers = voiceGuardHeaders(access);

  if (
    mode === "voice" &&
    (!process.env.ELEVENLABS_API_KEY?.trim() || !getVoiceId())
  ) {
    return NextResponse.json(
      { error: "ELEVENLABS_API_KEY or ELEVENLABS_VOICE_ID is not set" },
      { status: 503, headers },
    );
  }

  try {
    let speech: Awaited<ReturnType<typeof synthesizeSpeech>> | null = null;
    let greetingAudioError: string | null = null;
    if (mode === "voice") {
      try {
        speech = await synthesizeSpeech(VOICE_SESSION_GREETING);
      } catch (err) {
        greetingAudioError =
          err instanceof Error ? err.message : "Could not speak the greeting";
        console.error("[voice-session] greeting", greetingAudioError);
      }
    }
    const scribe = mode === "voice" ? await createRealtimeScribeToken() : null;
    const grant = issueFormFillGrant();

    return NextResponse.json(
      {
        mode,
        greeting: VOICE_SESSION_GREETING,
        ...(greetingAudioError ? { greetingAudioError } : {}),
        ...(speech
          ? {
              greetingAudioBase64: speech.audioBase64,
              greetingAudioContentType: speech.contentType,
            }
          : {}),
        ...(scribe
          ? {
              token: scribe.token,
              modelId: getSttModel(),
              websocketUrl: "wss://api.elevenlabs.io/v1/speech-to-text/realtime",
              expiresInSeconds: scribe.expiresInSeconds,
            }
          : {}),
        formFillGrant: grant.grant,
        formFillGrantExpiresInSeconds: grant.expiresInSeconds,
      },
      { headers },
    );
  } catch (err) {
    console.error(
      "[voice-session]",
      err instanceof Error ? err.message : "token failed",
    );
    return NextResponse.json(
      { error: "Could not start voice session" },
      { status: 502, headers },
    );
  }
}
