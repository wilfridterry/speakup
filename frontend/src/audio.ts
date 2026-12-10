import { api } from "./api";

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

function browserSpeak(text: string, slow: boolean) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = slow ? 0.7 : 1;
  synth.speak(u);
}

/** Neural voice from the server (cached); falls back to the browser's speechSynthesis. */
export async function speak(text: string, slow = false, voice = "us") {
  let url: string;
  try {
    url = await load(text, slow, voice);
  } catch {
    browserSpeak(text, slow);
    return;
  }
  try {
    player.pause();
    player.src = url;
    await player.play();
  } catch {
    // autoplay blocked (no tap yet) — the 🔊 buttons still work
  }
}

/** Fetch audio ahead of time so playback is instant when the answer is revealed. */
export function prefetch(text: string, voice = "us") {
  load(text, false, voice).catch(() => {});
}

/** Play a user recording through the same unlocked element. */
export function playUrl(url: string) {
  player.pause();
  player.src = url;
  player.play().catch(() => {});
}
