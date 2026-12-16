"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Speaks text in the shopkeeper's language:
 *  - Real mode: server translates (if needed) + Bulbul TTS → mp3 playback.
 *  - Mock mode: falls back to the browser's built-in speech synthesis so
 *    the flow still works offline.
 */
export function useSpeech() {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [spokenText, setSpokenText] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const speak = useCallback(async (text: string, languageCode: string, sourceLanguageCode?: string) => {
    setSpeaking(true);
    setError(null);
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, languageCode, sourceLanguageCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Could not generate speech.");
      }

      if (data.mock || !data.audioBase64) {
        // Offline/demo fallback: browser speech synthesis.
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(data.text);
          utterance.lang = languageCode;
          utterance.rate = 0.95;
          window.speechSynthesis.speak(utterance);
          setSpokenText(data.text);
          setAudioUrl(null);
        } else {
          setError("Speech playback is not supported in this browser.");
        }
      } else {
        setAudioUrl(`data:audio/mp3;base64,${data.audioBase64}`);
        setSpokenText(data.text);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate speech.");
    } finally {
      setSpeaking(false);
    }
  }, []);

  const stop = useCallback(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    audioRef.current?.pause();
    setAudioUrl(null);
  }, []);

  return { speak, stop, speaking, audioUrl, spokenText, error, audioRef };
}
