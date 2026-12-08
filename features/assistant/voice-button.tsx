"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

import { cn } from "@/lib/utils";

/** The parts of the browser's speech recognition we use (Chrome, Edge and Safari have it; Firefox does not). */
type RecognitionResult = ArrayLike<{ transcript: string }>;
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type Props = {
  /** "sv-SE" or "en-US". */
  lang: string;
  /** What is already written: speech is added after it. */
  draft: string;
  onDraft: (text: string) => void;
  disabled?: boolean;
  labelStart: string;
  labelStop: string;
};

/**
 * Microphone button in the chat box: speak the answer instead of typing it.
 * Uses the browser's own speech recognition, so it costs nothing. Not shown
 * in browsers that lack it.
 */
export function VoiceButton({ lang, draft, onDraft, disabled, labelStart, labelStop }: Props) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => {
    setSupported(recognitionConstructor() !== null);
    return () => recognition.current?.stop();
  }, []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Ctor = recognitionConstructor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    const before = draft.trim();
    rec.onresult = (event) => {
      let spoken = "";
      for (let i = 0; i < event.results.length; i += 1) spoken += event.results[i][0]?.transcript ?? "";
      onDraft(before ? `${before} ${spoken.trim()}` : spoken.trim());
    };
    const done = () => {
      setListening(false);
      recognition.current = null;
    };
    rec.onend = done;
    rec.onerror = done;
    recognition.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      aria-pressed={listening}
      aria-label={listening ? labelStop : labelStart}
      title={listening ? labelStop : labelStart}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
        listening && "border-transparent bg-red-600 text-white hover:bg-red-600",
      )}
    >
      {listening ? <Square className="h-4 w-4 fill-current" aria-hidden="true" /> : <Mic className="h-[18px] w-[18px]" aria-hidden="true" />}
    </button>
  );
}
