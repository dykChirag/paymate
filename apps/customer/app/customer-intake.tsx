"use client";

import { useRef } from "react";
import type { VoiceFillFields } from "../lib/complaint-form";
import Intake from "./intake";
import VoicePreview from "./voice-preview";

export default function CustomerIntake() {
  const apply = useRef<((draft: VoiceFillFields) => void) | null>(null);
  return (
    <>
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
