/**
 * ElevenLabs realtime speech-to-text, plus a short spoken greeting.
 * Browser clients connect with a single-use token. The API key stays on the server.
 * ELEVENLABS_VOICE_ID is the premade voice for that greeting.
 * ELEVENLABS_AGENT_ID is unused: this is not a conversational agent.
 *
 * @see https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/realtime/client-side-streaming
 */

const ALLOWED_MODELS = new Set(["scribe_v2_realtime", "scribe_v3_live"]);

export class ElevenLabsRequestError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function elevenLabsError(response: Response, fallback: string): Promise<ElevenLabsRequestError> {
  let message = fallback;
  let code: string | null = null;
  try {
    const body = (await response.json()) as {
      detail?: { message?: string; code?: string } | string;
    };
    if (typeof body.detail === "string") message = body.detail;
    else if (body.detail?.message) {
      message = body.detail.message;
      code = body.detail.code ?? null;
    }
  } catch {
    message = fallback;
  }
  return new ElevenLabsRequestError(message, response.status, code);
}

export function getSttModel(): string {
  const model = process.env.ELEVENLABS_STT_MODEL?.trim() || "scribe_v2_realtime";
  return ALLOWED_MODELS.has(model) ? model : "scribe_v2_realtime";
}

export async function createRealtimeScribeToken(): Promise<{
  token: string;
  expiresInSeconds: number;
}> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is not set");
  }

  const url = new URL("https://api.elevenlabs.io/v1/single-use-token/realtime_scribe");
  const maxSession = process.env.ELEVENLABS_STT_MAX_SESSION_SECONDS?.trim();
  if (maxSession && /^\d+$/.test(maxSession)) {
    url.searchParams.set("max_session_duration_seconds", maxSession);
  }

  const response = await fetch(url, {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    cache: "no-store",
  });

  if (!response.ok) {
    console.error("[elevenlabs] token request failed", response.status);
    throw await elevenLabsError(response, "ElevenLabs token request failed");
  }

  const body = (await response.json()) as { token?: unknown };
  if (typeof body.token !== "string" || !body.token) {
    throw new Error("ElevenLabs token missing");
  }

  return { token: body.token, expiresInSeconds: 15 * 60 };
}

/** Cheap, low-latency voice for the session greeting. */
const GREETING_TTS_MODEL = "eleven_flash_v2_5";

export function getVoiceId(): string | null {
  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim();
  return voiceId || null;
}

export async function synthesizeSpeech(text: string): Promise<{
  audioBase64: string;
  contentType: string;
}> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const voiceId = getVoiceId();
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not set");
  if (!voiceId) throw new Error("ELEVENLABS_VOICE_ID is not set");

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_22050_32`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: GREETING_TTS_MODEL,
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    console.error("[elevenlabs] speech request failed", response.status);
    throw await elevenLabsError(response, "ElevenLabs speech request failed");
  }

  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length === 0) throw new Error("ElevenLabs speech was empty");

  return {
    audioBase64: audio.toString("base64"),
    contentType: response.headers.get("content-type") ?? "audio/mpeg",
  };
}
