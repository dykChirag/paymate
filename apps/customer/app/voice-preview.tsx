"use client";

import { useEffect, useRef, useState } from "react";
import type { VoiceFillFields } from "../lib/complaint-form";
import { fillComplaintFromTranscript } from "./fill-form";
import { startLiveVoice } from "./live-voice";

const samples = {
  English: [
    "My name is Priya Sharma. My email is priya.sharma@example.com and my mobile is 9876543210.",
    "I paid 499 rupees to Swiggy with PhonePe UPI on 20 November 2026. The payment failed after a gateway timeout and the order was not placed. I agree to data processing.",
  ],
  हिन्दी: [
    "मेरा नाम प्रिया शर्मा है। ईमेल priya.sharma@example.com और मोबाइल 9876543210 है।",
    "मैंने 20 नवम्बर 2026 को Swiggy पर PhonePe UPI से 499 रुपये दिए। गेटवे टाइमआउट के बाद पेमेंट फेल हो गया और ऑर्डर नहीं बना। मैं डेटा प्रोसेसिंग के लिए सहमत हूँ।",
  ],
};
type Phase = "off" | "connecting" | "speaking" | "listening";

export default function VoicePreview({
  onReview,
}: {
  onReview: (draft: VoiceFillFields) => void;
}) {
  const screen = useRef<HTMLDialogElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const run = useRef(0);
  const liveRef = useRef(false);
  const textRef = useRef("");
  const partialRef = useRef("");
  const [language, setLanguage] = useState<keyof typeof samples>("English");
  const [phase, setPhase] = useState<Phase>("off");
  const [live, setLive] = useState(false);
  const [text, setText] = useState("");
  const [partial, setPartial] = useState("");
  const [typing, setTyping] = useState(false);
  const [filling, setFilling] = useState(false);
  const [error, setError] = useState("");
  const shown = [text, partial].filter(Boolean).join(" ");

  function turnOff() {
    run.current += 1;
    stopRef.current?.();
    stopRef.current = null;
    liveRef.current = false;
    if (partialRef.current) {
      const kept = [textRef.current, partialRef.current].filter(Boolean).join(" ");
      textRef.current = kept;
      partialRef.current = "";
      setText(kept);
    }
    setLive(false);
    setPhase("off");
    setPartial("");
  }

  useEffect(() => () => stopRef.current?.(), []);

  function ensureAudio() {
    audioRef.current ??= new AudioContext();
    return audioRef.current;
  }

  async function toggleOrb() {
    if (liveRef.current) {
      turnOff();
      return;
    }
    const audio = ensureAudio();
    await audio.resume();
    const id = ++run.current;
    liveRef.current = true;
    setLive(true);
    setPhase("connecting");
    setError("");
    setTyping(false);
    try {
      const handle = await startLiveVoice({
        audio,
        language: language === "हिन्दी" ? "hi" : "en",
        aborted: () => run.current !== id,
        onPhase: (next) => {
          if (run.current === id) setPhase(next);
        },
        onError: (message) => {
          if (run.current === id) setError(message);
        },
        attach: (stop) => {
          if (run.current !== id) {
            stop();
            return;
          }
          stopRef.current = stop;
        },
        onPartial: (chunk) => {
          if (run.current !== id) return;
          partialRef.current = chunk;
          setPartial(chunk);
        },
        onCommitted: (chunk) => {
          if (run.current !== id) return;
          partialRef.current = "";
          const next = [textRef.current, chunk].filter(Boolean).join(" ");
          textRef.current = next;
          setPartial("");
          setText(next);
        },
      });
      if (run.current !== id) {
        handle.stop();
        return;
      }
      stopRef.current = handle.stop;
    } catch (err) {
      if (run.current !== id) return;
      stopRef.current?.();
      stopRef.current = null;
      liveRef.current = false;
      setLive(false);
      setPhase("off");
      setError(err instanceof Error ? err.message : "Voice could not start.");
    }
  }

  function close() {
    turnOff();
    screen.current?.close();
  }

  async function review() {
    turnOff();
    setError("");
    setFilling(true);
    const result = await fillComplaintFromTranscript(shown);
    setFilling(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    screen.current?.close();
    onReview(result.fields);
  }

  return (
    <>
      <button onClick={() => screen.current?.showModal()}>Try voice support</button>
      <dialog className="voiceScreen" ref={screen} aria-labelledby="voice-title" onClose={turnOff}>
        <div className="studio">
          <div className="voiceTop">
            <strong id="voice-title">PAYMATE.AI Voice Support</strong>
            <button aria-label="Close voice support" onClick={close}>
              ×
            </button>
          </div>
          <div className="voiceStage">
            <button
              type="button"
              className={"voiceOrb" + (live ? " pulsing" : " quiet")}
              aria-pressed={live}
              aria-label={live ? "Turn microphone and speaker off" : "Turn microphone and speaker on"}
              onClick={() => void toggleOrb()}
            />
            <h2 aria-live="polite">
              {filling
                ? "Filling the form…"
                : {
                    off: "Click the orb",
                    connecting: "Starting microphone and speaker…",
                    speaking: "Speaking…",
                    listening: "Listening…",
                  }[phase]}
            </h2>
            <p>
              {live
                ? "Click the orb again to turn the microphone and speaker off."
                : "Click the orb to turn the microphone and speaker on. The order ID and transaction ID are read from your payment screenshot."}
            </p>
          </div>
          <section className="transcript">
            <div className="voiceTop">
              <h3>Live transcript</h3>
              <select
                aria-label="Language"
                disabled={live}
                value={language}
                onChange={(e) => setLanguage(e.target.value as keyof typeof samples)}
              >
                {Object.keys(samples).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </div>
            {typing ? (
              <textarea
                aria-label="Complaint transcript"
                placeholder="Describe your payment issue…"
                value={text}
                onChange={(e) => {
                  textRef.current = e.target.value;
                  setText(e.target.value);
                }}
              />
            ) : (
              <p aria-live="polite">{shown || "Click the orb and speak, or type your complaint."}</p>
            )}
            {error && <p className="voiceError">{error}</p>}
            <div className="voiceControls">
              {!live && !shown.trim() && (
                <button
                  onClick={() => {
                    const sample = samples[language].join(" ");
                    partialRef.current = "";
                    textRef.current = sample;
                    setPartial("");
                    setTyping(false);
                    setText(sample);
                  }}
                >
                  Use sample text
                </button>
              )}
              {!live && !typing && (
                <button onClick={() => setTyping(true)}>{text ? "Edit transcript" : "Type instead"}</button>
              )}
              <button disabled={!shown.trim() || filling} onClick={() => void review()}>
                {filling ? "Filling the form…" : "Review complaint details →"}
              </button>
            </div>
          </section>
        </div>
      </dialog>
    </>
  );
}
