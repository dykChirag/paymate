"use client";

import { startSpokenSession } from "./fill-form";

const OUTPUT_RATE = 16_000;

export type LiveVoiceHandle = { stop: () => void };

/**
 * Plays the spoken greeting, then streams the microphone to ElevenLabs.
 * Call only after AudioContext.resume() inside the orb click.
 */
export async function startLiveVoice(options: {
  audio: AudioContext;
  language: "en" | "hi";
  aborted: () => boolean;
  onPhase: (phase: "speaking" | "listening") => void;
  onPartial: (text: string) => void;
  onCommitted: (text: string) => void;
  onError: (message: string) => void;
  attach: (stop: () => void) => void;
}): Promise<LiveVoiceHandle> {
  let stopped = false;
  let source: AudioBufferSourceNode | null = null;
  let stream: MediaStream | null = null;
  let socket: WebSocket | null = null;
  let processor: ScriptProcessorNode | null = null;
  let mute: GainNode | null = null;
  let mic: MediaStreamAudioSourceNode | null = null;

  const stop = () => {
    stopped = true;
    if (source) {
      try {
        source.stop();
      } catch {
        /* already ended */
      }
      source.disconnect();
      source = null;
    }
    processor?.disconnect();
    processor = null;
    mic?.disconnect();
    mic = null;
    mute?.disconnect();
    mute = null;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    socket = null;
  };
  options.attach(stop);

  const session = await startSpokenSession();
  if (stopped || options.aborted()) return { stop };
  if (!session.ok) throw new Error(session.error);

  if (session.greetingAudioBase64) {
    options.onPhase("speaking");
    await playGreeting(options.audio, session.greetingAudioBase64, () => stopped, (node) => {
      source = node;
    });
    source = null;
  } else if (session.greetingAudioError) {
    options.onError(session.greetingAudioError);
  }

  if (stopped || options.aborted()) return { stop };
  if (!session.token || !session.modelId || !session.websocketUrl) {
    throw new Error("The microphone could not connect.");
  }

  options.onPhase("listening");
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch {
    throw new Error("Allow the microphone, then click the orb again.");
  }
  if (stopped || options.aborted()) {
    stop();
    return { stop };
  }

  const url = new URL(session.websocketUrl);
  url.searchParams.set("model_id", session.modelId);
  url.searchParams.set("token", session.token);
  url.searchParams.set("audio_format", "pcm_16000");
  url.searchParams.set("commit_strategy", "vad");
  url.searchParams.set("language_code", options.language);

  socket = new WebSocket(url);
  const activeSocket = socket;
  await new Promise<void>((resolve, reject) => {
    activeSocket.onopen = () => resolve();
    activeSocket.onerror = () => reject(new Error("The microphone could not connect."));
  });
  if (stopped || options.aborted()) {
    stop();
    return { stop };
  }

  activeSocket.onmessage = (event) => {
    if (typeof event.data !== "string") return;
    let payload: { message_type?: string; text?: string; message?: string; error?: string };
    try {
      payload = JSON.parse(event.data) as typeof payload;
    } catch {
      return;
    }
    if (payload.message_type === "partial_transcript" && payload.text) {
      options.onPartial(payload.text);
    } else if (payload.message_type === "committed_transcript" && payload.text) {
      options.onCommitted(payload.text);
    } else if (
      payload.message_type === "error" ||
      payload.message_type === "auth_error" ||
      payload.message_type === "input_error"
    ) {
      options.onError(payload.message || payload.error || "The microphone stopped.");
    }
  };

  mic = options.audio.createMediaStreamSource(stream);
  processor = options.audio.createScriptProcessor(4096, 1, 1);
  mute = options.audio.createGain();
  mute.gain.value = 0;
  mic.connect(processor);
  processor.connect(mute);
  mute.connect(options.audio.destination);
  processor.onaudioprocess = (event) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    const pcm = downsample(event.inputBuffer.getChannelData(0), options.audio.sampleRate, OUTPUT_RATE);
    socket.send(
      JSON.stringify({
        message_type: "input_audio_chunk",
        audio_base_64: pcmToBase64(pcm),
        commit: false,
        sample_rate: OUTPUT_RATE,
      }),
    );
  };

  return { stop };
}

function playGreeting(
  audio: AudioContext,
  base64: string,
  isStopped: () => boolean,
  takeSource: (node: AudioBufferSourceNode) => void,
): Promise<void> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const copy = bytes.buffer.slice(0);
  return new Promise((resolve, reject) => {
    audio.decodeAudioData(copy).then(
      (buffer) => {
        if (isStopped()) {
          resolve();
          return;
        }
        const node = audio.createBufferSource();
        node.buffer = buffer;
        node.connect(audio.destination);
        takeSource(node);
        node.onended = () => resolve();
        node.start();
      },
      () => reject(new Error("The greeting could not be played.")),
    );
  });
}

function downsample(input: Float32Array, inputRate: number, outputRate: number): Int16Array {
  if (inputRate === outputRate) return floatToPcm(input);
  const ratio = inputRate / outputRate;
  const length = Math.max(1, Math.round(input.length / ratio));
  const result = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const start = Math.min(input.length - 1, Math.floor(i * ratio));
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j] ?? 0;
    result[i] = floatSample(sum / (end - start));
  }
  return result;
}

function floatToPcm(input: Float32Array): Int16Array {
  const result = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) result[i] = floatSample(input[i] ?? 0);
  return result;
}

function floatSample(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, sample));
  return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
}

function pcmToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i] ?? 0);
  return btoa(binary);
}
