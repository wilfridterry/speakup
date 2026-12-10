import { tg } from "./tg";

export type NoteData = {
  en: string;
  ru: string;
  example_en: string;
  example_ru: string;
  tip: string;
};
export type Note = NoteData & { id: number; progress?: { recog?: number | null; prod?: number | null } };

export type Counts = { due: number; new: number; new_total: number };
export type Stats = {
  streak: number;
  reviewed_today: number;
  accuracy_today: number | null;
  total_phrases: number;
  learned_phrases: number;
  studied_today: boolean;
  active_days: number;
  rest_days_left: number;
};
export type Me = {
  id: number;
  first_name: string;
  level: string;
  reminder_hour: number | null;
  utc_offset_minutes: number;
  counts: Counts;
  stats: Stats;
};
export type DeckSummary = Counts & { id: number; title: string; topic: string; size: number };
export type DeckFull = Counts & { id: number; title: string; topic: string; notes: Note[] };
export type Generated = { title: string; notes: NoteData[] };
export type Draft = {
  id: string;
  topic: string;
  count: number;
  status: "running" | "done" | "error";
  elapsed: number;
  expected: number;
  title: string;
  notes: NoteData[];
  error: string;
};
export type QueueItem = {
  card_id: number;
  direction: "recog" | "prod";
  is_new: boolean;
  reps: number;
  deck_title: string;
  note: Note;
  intervals: Record<string, string>;
};
export type Correction = { original: string; corrected: string; explanation_ru: string };
export type TutorTurn = {
  hint_ru: string;
  corrections: Correction[];
  better_way: string;
  reply: string;
  used_target_phrases: string[];
  goal_done: boolean;
};
export type Scenario = {
  title_ru: string;
  situation_ru: string;
  goal_ru: string;
  ai_role: string;
  target_phrases: string[];
  opening_line: string;
};
export type Strictness = "gentle" | "normal" | "strict";
export type SessionSummary = {
  goal_achieved: boolean;
  praise_ru: string;
  used_phrases: string[];
  missed_phrases: string[];
  mistakes: Correction[];
  phrases_to_learn: string[];
  next_tip_ru: string;
};
export type Fluency = {
  transcript: string;
  words: number;
  speaking_seconds: number;
  wpm: number;
  long_pauses: number;
  mean_run: number;
  used_phrases: string[];
};
type Retention = { actual: number | null; predicted: number | null; n: number };
export type Analytics = {
  memory: {
    phrases: number;
    seen: number;
    long_term: number;
    recall_now: Record<string, number>;
    retention: { recog: Retention; prod: Retention };
    target: number;
    forecast: number[];
  };
  weekly: {
    week: string;
    reviews: number;
    minutes: number;
    prod_retention: number | null;
    speech_score: number | null;
    chat_turns: number;
    words_per_turn: number | null;
    error_free: number | null;
    self_fix: number | null;
    phrases_per_turn: number | null;
    goals: number;
    best_wpm: number | null;
  }[];
  errors: { total: number; turns: number; categories: { category: string; label: string; count: number; before: number }[] };
  fluency: { date: string; topic: string; wpm: number[]; pauses_pm: (number | null)[] }[];
  sounds: { contrast: string; total: number; accuracy: number | null; first: number | null; last: number | null }[];
  activity: { date: string; n: number }[];
  insights: { kind: "good" | "warn" | "tip"; text: string }[];
};
export type PracticeContext = {
  deckId?: number;
  topic?: string;
  scenario?: Scenario | null;
  strictness: Strictness;
};
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type SpokenWord = { text: string; status: "ok" | "unclear" | "wrong" | "missing" | "any"; heard: string | null };
export type SpeechCheck = {
  transcript: string;
  score: number;
  words: SpokenWord[];
  extra: string[];
  suggested_rating: number;
};

async function upload<T>(path: string, form: FormData): Promise<T> {
  const h = headers();
  delete h["Content-Type"]; // browser sets the multipart boundary
  const r = await fetch(`/api${path}`, { method: "POST", headers: h, body: form });
  if (!r.ok) {
    let msg = `${r.status}`;
    try {
      msg = (await r.json()).detail ?? msg;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return r.json();
}

function audioForm(audio: Blob): FormData {
  const f = new FormData();
  const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  f.append("audio", audio, `rec.${ext}`);
  return f;
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (tg?.initData) h["X-Telegram-Init-Data"] = tg.initData;
  return h;
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api${path}`, {
    method,
    headers: headers(),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) {
    let msg = `${r.status}`;
    try {
      msg = (await r.json()).detail ?? msg;
    } catch {
      /* ignore */
    }
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return r.json();
}

export const api = {
  me: () => req<Me>("GET", "/me"),
  updateMe: (b: Partial<Pick<Me, "level" | "reminder_hour" | "utc_offset_minutes">>) => req("PATCH", "/me", b),
  decks: () => req<DeckSummary[]>("GET", "/decks"),
  deck: (id: number) => req<DeckFull>("GET", `/decks/${id}`),
  deleteDeck: (id: number) => req("DELETE", `/decks/${id}`),
  generate: (topic: string, count: number) => req<Draft>("POST", "/decks/generate", { topic, count }),
  draft: () => req<Draft | null>("GET", "/decks/draft"),
  dropDraft: () => req("DELETE", "/decks/draft"),
  generateMore: (id: number, count: number) => req<Generated>("POST", `/decks/${id}/generate-more?count=${count}`),
  createDeck: (title: string, topic: string, notes: NoteData[]) =>
    req<{ id: number }>("POST", "/decks", { title, topic, notes }),
  addNotes: (deckId: number, notes: NoteData[]) => req("POST", `/decks/${deckId}/notes`, { notes }),
  updateNote: (id: number, n: NoteData) => req<Note>("PUT", `/notes/${id}`, n),
  deleteNote: (id: number) => req("DELETE", `/notes/${id}`),
  fromText: (text: string) => req<{ deck_id: number; note: NoteData }>("POST", "/cards/from-text", { text }),
  queue: (deckId?: number, quick = false) => {
    const q = new URLSearchParams();
    if (deckId) q.set("deck_id", String(deckId));
    if (quick) q.set("quick", "true");
    return req<QueueItem[]>("GET", `/review/queue${q.size ? `?${q}` : ""}`);
  },
  answer: (cardId: number, rating: number, duration_ms: number, reps: number) =>
    req<{ due: string; again: QueueItem | null }>("POST", `/review/${cardId}`, { rating, duration_ms, reps }),
  practice: (history: ChatMessage[], ctx: PracticeContext, retry = false) =>
    req<TutorTurn>("POST", "/practice", {
      history,
      deck_id: ctx.deckId,
      topic: ctx.topic,
      scenario: ctx.scenario ?? null,
      strictness: ctx.strictness,
      retry,
    }),
  scenario: (deckId?: number, topic?: string, avoidTitles: string[] = []) =>
    req<Scenario>("POST", "/practice/scenario", { deck_id: deckId, topic, avoid_titles: avoidTitles }),
  summary: (history: ChatMessage[], ctx: PracticeContext) =>
    req<SessionSummary>("POST", "/practice/summary", {
      history,
      deck_id: ctx.deckId,
      topic: ctx.topic,
      scenario: ctx.scenario ?? null,
      strictness: ctx.strictness,
    }),
  checkSpeech: (audio: Blob, target: { cardId?: number; text?: string }) => {
    const f = audioForm(audio);
    if (target.cardId) f.append("card_id", String(target.cardId));
    if (target.text) f.append("text", target.text);
    return upload<SpeechCheck>("/speech/check", f);
  },
  transcribe: (audio: Blob) => upload<{ text: string }>("/speech/transcribe", audioForm(audio)),
  fluency: (audio: Blob, phrases: string[], meta: { round: number; seconds: number; sessionId: string; topic: string }) => {
    const f = audioForm(audio);
    f.append("phrases", JSON.stringify(phrases));
    f.append("round", String(meta.round));
    f.append("seconds", String(meta.seconds));
    f.append("session_id", meta.sessionId);
    f.append("topic", meta.topic.slice(0, 200));
    return upload<Fluency>("/speech/fluency", f);
  },
  analytics: () => req<Analytics>("GET", "/analytics"),
  logSounds: (results: Record<string, [number, number]>) => req("POST", "/analytics/sounds", { results }),
  monologue: (deckId?: number) =>
    req<{ topic: string; phrases: string[] }>("GET", `/practice/monologue${deckId ? `?deck_id=${deckId}` : ""}`),
  tts: async (text: string, slow = false, voice = "us"): Promise<Blob> => {
    const q = `text=${encodeURIComponent(text)}&slow=${slow}&voice=${voice}`;
    const r = await fetch(`/api/tts?${q}`, { headers: headers() });
    if (!r.ok) throw new Error("tts");
    return r.blob();
  },
};
