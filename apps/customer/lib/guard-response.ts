import { NextResponse } from "next/server";
import { voiceGuardDenied, type VoiceGuardResult } from "./voice-guard";

export function guardResponse(result: Extract<VoiceGuardResult, { ok: false }>) {
  const denied = voiceGuardDenied(result);
  return NextResponse.json(denied.body, {
    status: denied.status,
    headers: denied.headers,
  });
}
