import { useEffect, useRef, useState } from "react";
import { audioContext, setAudioSession, stopAudio } from "./audio";

function pickMime(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return candidates.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) ?? "";
}

export const recordingSupported = () =>
  typeof navigator.mediaDevices?.getUserMedia === "function" && typeof window.MediaRecorder === "function";

export function levelOf(samples: Uint8Array): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (const v of samples) {
    const x = (v - 128) / 128;
    sum += x * x;
  }
  const rms = Math.sqrt(sum / samples.length);
  return Math.min(1, rms * 4);
}

export function useRecorder(maxMs = 15000) {
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const ticker = useRef<number | undefined>(undefined);
  const meter = useRef<{ frame: number; source: MediaStreamAudioSourceNode } | null>(null);
  const busy = useRef(false);

  const stopMeter = () => {
    if (!meter.current) return;
    cancelAnimationFrame(meter.current.frame);
    meter.current.source.disconnect();
    meter.current = null;
    setLevel(0);
  };

  const startMeter = (stream: MediaStream) => {
    const c = audioContext();
    if (!c) return;
    c.resume().catch(() => {});
    try {
      const source = c.createMediaStreamSource(stream);
      const analyser = c.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let last = 0;
      const tick = (t: number) => {
        if (!meter.current) return;
        if (t - last > 70) {
          analyser.getByteTimeDomainData(data);
          setLevel(levelOf(data));
          last = t;
        }
        meter.current.frame = requestAnimationFrame(tick);
      };
      meter.current = { frame: requestAnimationFrame(tick), source };
    } catch {
      meter.current = null;
    }
  };

  const cleanup = () => {
    window.clearTimeout(timer.current);
    window.clearInterval(ticker.current);
    stopMeter();
    rec.current?.stream.getTracks().forEach((t) => t.stop());
    rec.current = null;
    setRecording(false);
    setAudioSession("playback");
  };

  useEffect(
    () => () => {
      if (rec.current?.state === "recording") rec.current.stop();
      cleanup();
    },
    [],
  );

  const start = async (): Promise<Blob | null> => {
    if (busy.current || rec.current) return null;
    busy.current = true;
    setStarting(true);
    setError("");
    stopAudio();
    setAudioSession("play-and-record");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      setAudioSession("playback");
      setError("Нет доступа к микрофону. Разреши его в настройках Telegram или телефона.");
      return null;
    } finally {
      busy.current = false;
      setStarting(false);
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
    setSeconds(0);
    const began = Date.now();
    ticker.current = window.setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 250);
    startMeter(stream);
    timer.current = window.setTimeout(stop, maxMs);
    return done;
  };

  const stop = () => {
    if (rec.current?.state === "recording") rec.current.stop();
  };

  return { recording, starting, seconds, level, error, start, stop };
}
