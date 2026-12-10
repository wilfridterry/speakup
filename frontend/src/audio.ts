import { useSyncExternalStore } from "react";
import { api } from "./api";

// ---------- what is playing now (so buttons can show ⏳ / a pulse) ----------

export type AudioState = { key: string; phase: "loading" | "playing" } | null;
let current: AudioState = null;
let seq = 0; // the latest speak() call wins; older ones stop quietly
const listeners = new Set<() => void>();

function setAudio(s: AudioState) {
  current = s;
  listeners.forEach((l) => l());
}

export const audioKey = (text: string, slow = false, voice = "us") => `${voice}|${slow}|${text}`;

export function useAudioState(): AudioState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

// One shared <audio> element. iOS WebKit only lets a page play sound programmatically
// after the element was started inside a user gesture, so we "unlock" it on the first tap.
const player = new Audio();
let unlocked = false;
const SILENCE = silentWav();

/** 50 ms of silence as a valid 8 kHz mono WAV data URI. */
function silentWav(): string {
  const samples = 400;
  const buf = new DataView(new ArrayBuffer(44 + samples));
  const str = (o: number, t: string) => [...t].forEach((ch, i) => buf.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  buf.setUint32(4, 36 + samples, true);
  str(8, "WAVEfmt ");
  buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true); // PCM
  buf.setUint16(22, 1, true); // mono
  buf.setUint32(24, 8000, true);
  buf.setUint32(28, 8000, true);
  buf.setUint16(32, 1, true);
  buf.setUint16(34, 8, true);
  str(36, "data");
  buf.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) buf.setUint8(44 + i, 128); // 8-bit silence
  let bin = "";
  new Uint8Array(buf.buffer).forEach((b) => (bin += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

function unlock() {
  if (unlocked) return;
  unlocked = true;
  player.src = SILENCE;
  player.play().catch(() => {
    unlocked = false; // try again on the next tap
  });
}
window.addEventListener("pointerdown", unlock, { capture: true });
window.addEventListener("keydown", unlock, { capture: true });

// Cache promises, not results: the same phrase requested twice at once is fetched once.
const cache = new Map<string, Promise<string>>();

function load(text: string, slow: boolean, voice = "us"): Promise<string> {
  const key = `${voice}|${slow}|${text}`;
  let p = cache.get(key);
  if (!p) {
    p = api.tts(text, slow, voice).then((b) => URL.createObjectURL(b));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

function browserSpeak(text: string, slow: boolean, key: string) {
  const synth = window.speechSynthesis;
  if (!synth) {
    setAudio(null);
    return;
  }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = slow ? 0.7 : 1;
  u.onstart = () => setAudio({ key, phase: "playing" });
  u.onend = u.onerror = () => {
    if (current?.key === key) setAudio(null);
  };
  synth.speak(u);
}

// Only a sound that is actually playing can end; switching src mid-load also fires events.
const stopped = () => {
  if (current?.phase === "playing") setAudio(null);
};
player.addEventListener("ended", stopped);
player.addEventListener("error", stopped);

/** Neural voice from the server (cached); falls back to the browser's speechSynthesis. */
export async function speak(text: string, slow = false, voice = "us") {
  const my = ++seq;
  const key = audioKey(text, slow, voice);
  setAudio({ key, phase: "loading" });
  let url: string;
  try {
    url = await load(text, slow, voice);
  } catch {
    if (my === seq) browserSpeak(text, slow, key);
    return;
  }
  if (my !== seq) return; // another sound was requested meanwhile
  try {
    player.pause();
    player.src = url;
    await player.play();
    if (my === seq) setAudio({ key, phase: "playing" });
  } catch {
    // autoplay blocked (no tap yet): the 🔊 buttons still work
    if (my === seq) setAudio(null);
  }
}

/** Fetch audio ahead of time so playback is instant when the answer is revealed. */
export function prefetch(text: string, voice = "us") {
  load(text, false, voice).catch(() => {});
}

/** Play a user recording through the same unlocked element. */
export function playUrl(url: string) {
  const my = ++seq;
  player.pause();
  player.src = url;
  player
    .play()
    .then(() => my === seq && setAudio({ key: `rec|${url}`, phase: "playing" }))
    .catch(() => my === seq && setAudio(null));
}
