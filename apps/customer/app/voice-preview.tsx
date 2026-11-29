"use client";

import { useEffect, useRef, useState } from "react";
import { extractComplaint, type Draft } from "./voice-draft";

const samples = {
  English: [
    "I ordered a product on Amazon yesterday.",
    "I paid ₹799 using UPI, but the order was not placed.",
  ],
  हिन्दी: [
    "मैंने कल Amazon पर ऑर्डर किया।",
    "मैंने UPI से 799 रुपये दिए लेकिन ऑर्डर नहीं हुआ।",
  ],
};
type Phase = "Ready" | "Listening" | "Processing" | "Speaking" | "Ended";
export default function VoicePreview({
  onReview,
}: {
  onReview: (draft: Draft) => void;
}) {
  const screen = useRef<HTMLDialogElement>(null);
  const [language, setLanguage] = useState<keyof typeof samples>("English");
  const [phase, setPhase] = useState<Phase>("Ready");
  const [muted, setMuted] = useState(false);
  const [text, setText] = useState("");
  const [line, setLine] = useState(0);
  const [typing, setTyping] = useState(false);
  const playing =
    phase === "Listening" || phase === "Processing" || phase === "Speaking";
  useEffect(() => {
    if (!playing || muted) return;
    const timer = window.setTimeout(
      () => {
        if (phase === "Listening") {
          const next = samples[language][line];
          setText((previous) => [previous, next].filter(Boolean).join(" "));
          if (line === 0) setLine(1);
          else setPhase("Processing");
        } else setPhase(phase === "Processing" ? "Speaking" : "Ended");
      },
      phase === "Processing" ? 700 : 1500,
    );
    return () => window.clearTimeout(timer);
  }, [playing, phase, line, language, muted]);
  function end() {
    setPhase("Ended");
    setMuted(false);
  }
  const draft = extractComplaint(text);
  return (
    <>
      <button onClick={() => screen.current?.showModal()}>
        Try voice support
      </button>
      <dialog
        className="voiceScreen"
        ref={screen}
        aria-labelledby="voice-title"
        onClose={end}
      >
        <div className="studio">
          <div className="voiceTop">
            <strong id="voice-title">PAYMATE.AI Voice Support</strong>
            <button
              aria-label="Close voice support"
              onClick={() => screen.current?.close()}
            >
              ×
            </button>
          </div>
          <div className="voiceStage">
            <div
              aria-hidden="true"
              className={"voiceOrb " + (playing && !muted ? "pulsing" : "")}
            />
            <h2 aria-live="polite">
              {muted
                ? "Microphone muted"
                : {
                    Ready: "Tell us what happened",
                    Listening: "Listening to your complaint…",
                    Processing: "Finding complaint details…",
                    Speaking: "Agent speaking…",
                    Ended: "Review your complaint details",
                  }[phase]}
            </h2>
            <p>
              {phase === "Speaking"
                ? "“Please check the details before continuing.”"
                : "Interactive demo · Simulated audio and transcript"}
            </p>
          </div>
          <section className="transcript">
            <div className="voiceTop">
              <h3>Live transcript</h3>
              <select
                aria-label="Demo language"
                disabled={playing}
                value={language}
                onChange={(e) =>
                  setLanguage(e.target.value as keyof typeof samples)
                }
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
                onChange={(e) => setText(e.target.value)}
              />
            ) : (
              <p aria-live="polite">
                {text || "Play a sample conversation or type your complaint."}
              </p>
            )}
            <div className="voiceTags">
              {Object.entries(draft)
                .filter(([k]) => k !== "Description")
                .map(([k, v]) => (
                  <span key={k}>
                    {k} · {v}
                  </span>
                ))}
            </div>
            <div className="voiceControls">
              {playing ? (
                <>
                  <button aria-pressed={muted} onClick={() => setMuted(!muted)}>
                    {muted ? "Resume demo" : "Mute demo"}
                  </button>
                  <button onClick={end}>End conversation</button>
                </>
              ) : (
                <>
                  {!text.trim() && (
                    <button
                      onClick={() => {
                        setLine(0);
                        setTyping(false);
                        setPhase("Listening");
                      }}
                    >
                      Play sample
                    </button>
                  )}
                  {!typing && (
                    <button onClick={() => setTyping(true)}>
                      {text ? "Edit transcript" : "Type instead"}
                    </button>
                  )}
                </>
              )}
              <button
                disabled={!text.trim() || playing}
                onClick={() => {
                  screen.current?.close();
                  onReview(draft);
                }}
              >
                Review complaint details →
              </button>
            </div>
          </section>
        </div>
      </dialog>
    </>
  );
}
