import { useEffect, useRef, useState } from "react";

function pickMime(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return candidates.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) ?? "";
}

export const recordingSupported = () => typeof navigator.mediaDevices?.getUserMedia === "function" && typeof window.MediaRecorder === "function";

/** Tap to start, tap to stop. Auto-stops after `maxMs`. Resolves with the recording. */
export function useRecorder(maxMs = 15000) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const starting = useRef(false); // getUserMedia can take seconds (permission prompt): ignore extra taps

  const cleanup = () => {
    window.clearTimeout(timer.current);
    rec.current?.stream.getTracks().forEach((t) => t.stop());
    rec.current = null;
    setRecording(false);
  };

  useEffect(() => () => {
    if (rec.current?.state === "recording") rec.current.stop();
    cleanup();
  }, []);

  const start = async (): Promise<Blob | null> => {
    if (starting.current || rec.current) return null;
    starting.current = true;
    setError("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      setError("Нет доступа к микрофону. Разреши его в настройках Telegram/телефона.");
      return null;
    } finally {
      starting.current = false;
    }
    const mime = pickMime();
    const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<Blob | null>((resolve) => {
      r.onstop = () => {
        cleanup();
        resolve(chunks.length ? new Blob(chunks, { type: r.mimeType || mime || "audio/webm" }) : null);
      };
    });
    rec.current = r;
    r.start();
    setRecording(true);
    timer.current = window.setTimeout(stop, maxMs);
    return done;
  };

  const stop = () => {
    if (rec.current?.state === "recording") rec.current.stop();
  };

  return { recording, error, start, stop };
}
