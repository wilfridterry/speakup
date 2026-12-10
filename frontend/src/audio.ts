import { useSyncExternalStore } from "react";
import { api } from "./api";

export type AudioState = { key: string; phase: "loading" | "playing" } | null;
let current: AudioState = null;
let seq = 0;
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

const player = new Audio();
const loud = new Audio();
let unlocked = false;
const SILENCE = silentWav();
const BOOST = 1.6;

type Session = { type: string };
const session = (navigator as Navigator & { audioSession?: Session }).audioSession;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function setAudioSession(type: "playback" | "play-and-record" | "auto") {
  try {
    if (session && session.type !== type) session.type = type;
  } catch {
    return;
  }
}

let ctx: AudioContext | null = null;
let boostReady = false;

export function audioContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctx = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    ctx = new Ctx();
  } catch {
    return null;
  }
  return ctx;
}

function setupBoost() {
  if (boostReady || (isIOS && !session)) return;
  const c = audioContext();
  if (!c) return;
  try {
    const source = c.createMediaElementSource(loud);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.25;
    const gain = c.createGain();
    gain.gain.value = BOOST;
    source.connect(comp).connect(gain).connect(c.destination);
    boostReady = true;
  } catch {
    boostReady = false;
  }
}

async function output(): Promise<HTMLAudioElement> {
  setAudioSession("playback");
  if (!boostReady || !ctx) return player;
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
  return ctx.state === "running" ? loud : player;
}

function silentWav(): string {
  const samples = 400;
  const buf = new DataView(new ArrayBuffer(44 + samples));
  const str = (o: number, t: string) => [...t].forEach((ch, i) => buf.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  buf.setUint32(4, 36 + samples, true);
  str(8, "WAVEfmt ");
  buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true);
  buf.setUint16(22, 1, true);
  buf.setUint32(24, 8000, true);
  buf.setUint32(28, 8000, true);
  buf.setUint16(32, 1, true);
  buf.setUint16(34, 8, true);
  str(36, "data");
  buf.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) buf.setUint8(44 + i, 128);
  let bin = "";
  new Uint8Array(buf.buffer).forEach((b) => (bin += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

function unlock() {
  if (unlocked) return;
  unlocked = true;
  setAudioSession("playback");
  setupBoost();
  ctx?.resume().catch(() => {});
  for (const el of [player, loud]) {
    el.src = SILENCE;
    el.play().catch(() => {
      unlocked = false;
    });
  }
}
window.addEventListener("pointerdown", unlock, { capture: true });
window.addEventListener("keydown", unlock, { capture: true });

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

const stopped = () => {
  if (current?.phase === "playing") setAudio(null);
};
for (const el of [player, loud]) {
  el.addEventListener("ended", stopped);
  el.addEventListener("error", stopped);
}

export function stopAudio() {
  seq++;
  player.pause();
  loud.pause();
  window.speechSynthesis?.cancel();
  setAudio(null);
}

async function playOn(url: string, my: number, key: string) {
  const el = await output();
  if (my !== seq) return;
  player.pause();
  loud.pause();
  el.src = url;
  try {
    await el.play();
    if (my === seq) setAudio({ key, phase: "playing" });
  } catch {
    if (my === seq) setAudio(null);
  }
}

export function toggleSpeak(text: string, slow = false, voice = "us") {
  if (current?.key === audioKey(text, slow, voice)) stopAudio();
  else speak(text, slow, voice);
}

export async function speak(text: string, slow = false, voice = "us") {
  const key = audioKey(text, slow, voice);
  const my = ++seq;
  setAudio({ key, phase: "loading" });
  let url: string;
  try {
    url = await load(text, slow, voice);
  } catch {
    if (my === seq) browserSpeak(text, slow, key);
    return;
  }
  if (my !== seq) return;
  await playOn(url, my, key);
}

export function prefetch(text: string, voice = "us") {
  load(text, false, voice).catch(() => {});
}

export const recordingKey = (url: string) => `rec|${url}`;

export function playUrl(url: string) {
  const key = recordingKey(url);
  if (current?.key === key) {
    stopAudio();
    return;
  }
  const my = ++seq;
  setAudio({ key, phase: "loading" });
  playOn(url, my, key);
}
