"use client";
import { useRef } from "react";
import Intake from "./intake";
import VoicePreview from "./voice-preview";
import type { Draft } from "./voice-draft";
export default function CustomerIntake() {
  const apply = useRef<((draft: Draft) => void) | null>(null);
  return (
    <>
      {" "}
      <section className="intro">
        <h1>
          Report a<br />
          payment issue.
        </h1>
        <p>
          Charged twice, missing a refund, or stuck with a pending payment? Tell
          us what happened
        </p>
        <div className="actions">
          <VoicePreview onReview={(draft) => apply.current?.(draft)} />
          <button popoverTarget="guide">How it works →</button>
        </div>
      </section>
      <Intake applyRef={apply} />
    </>
  );
}
