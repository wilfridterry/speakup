import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { audioKey, prefetch, speak, useAudioState } from "../audio";
import { haptic } from "../tg";

/** Listening drill on minimal pairs, the sounds Russian speakers mix up most.
 *  Hear a word from a random voice, pick which one it was. Training perception with many voices
 *  (high-variability phonetic training) also improves pronunciation. */
type Contrast = { id: string; title: string; hint: string; pairs: [string, string][] };

const CONTRASTS: Contrast[] = [
  {
    id: "i",
    title: "ship / sheep",
    hint: "Короткое расслабленное [ɪ] против долгого напряжённого [iː]. В русском есть только одно «и».",
    pairs: [["ship", "sheep"], ["bit", "beat"], ["fill", "feel"], ["sit", "seat"], ["hit", "heat"], ["chip", "cheap"]],
  },
  {
    id: "ae",
    title: "bad / bed",
    hint: "[æ] — широко открытый рот, между «а» и «э». [e] — обычное «э».",
    pairs: [["bad", "bed"], ["man", "men"], ["pan", "pen"], ["sad", "said"], ["had", "head"], ["bag", "beg"]],
  },
  {
    id: "a",
    title: "cat / cut",
    hint: "[æ] — широкое «э-а». [ʌ] — короткое «а» без напряжения.",
    pairs: [["cat", "cut"], ["bag", "bug"], ["hat", "hut"], ["ran", "run"], ["cap", "cup"]],
  },
  {
    id: "u",
    title: "full / fool",
    hint: "Короткое [ʊ] против долгого [uː].",
    pairs: [["full", "fool"], ["pull", "pool"], ["soot", "suit"]],
  },
  {
    id: "wv",
    title: "west / vest",
    hint: "[w] — губы трубочкой, зубы не касаются губы. [v] — верхние зубы на нижней губе.",
    pairs: [["west", "vest"], ["wine", "vine"], ["wet", "vet"], ["worse", "verse"]],
  },
  {
    id: "th",
    title: "think / sink",
    hint: "[θ] — кончик языка между зубами. Русские часто заменяют его на [s] или [t].",
    pairs: [["think", "sink"], ["thin", "tin"], ["three", "tree"], ["thank", "tank"], ["mouth", "mouse"]],
  },
  {
    id: "final",
    title: "bag / back",
    hint: "В английском звонкие согласные в конце слова НЕ оглушаются. Перед звонким гласный ещё и длиннее.",
    pairs: [["bag", "back"], ["dog", "dock"], ["cab", "cap"], ["bed", "bet"], ["eyes", "ice"], ["prize", "price"]],
  },
];

const VOICES = ["us", "us2", "us3", "us4", "gb", "gb2", "au", "ca"];
const SESSION = 20;

type Trial = { contrast: Contrast; pair: [string, string]; answer: 0 | 1; voice: string };
type Stats = Record<string, { right: number; total: number }>;

const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

function newTrial(pool: Contrast[]): Trial {
  const contrast = pick(pool);
  const pair = pick(contrast.pairs);
  return { contrast, pair, answer: Math.random() < 0.5 ? 0 : 1, voice: pick(VOICES) };
}

function loadStats(): Stats {
  try {
    return JSON.parse(localStorage.getItem("sounds:stats") || "{}");
  } catch {
    return {};
  }
}

export default function Sounds() {
  const audio = useAudioState();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [running, setRunning] = useState(false);
  const [trial, setTrial] = useState<Trial | null>(null);
  const [next, setNext] = useState<Trial | null>(null);
  const [picked, setPicked] = useState<0 | 1 | null>(null);
  const [n, setN] = useState(0);
  const [right, setRight] = useState(0);
  const [stats, setStats] = useState<Stats>(loadStats);
  const session = useRef<Record<string, [number, number]>>({}); // this session, by contrast title

  const pool = CONTRASTS.filter((c) => chosen.size === 0 || chosen.has(c.id));
  const word = (t: Trial) => t.pair[t.answer];

  const play = (t: Trial) => speak(word(t), false, t.voice);

  const show = (t: Trial) => {
    setTrial(t);
    setPicked(null);
    play(t);
    const following = newTrial(pool);
    setNext(following);
    prefetch(word(following), following.voice);
  };

  useEffect(() => {
    if (running && !trial) show(newTrial(pool));
  }, [running]);

  const answer = (i: 0 | 1) => {
    if (!trial || picked !== null) return;
    setPicked(i);
    const ok = i === trial.answer;
    haptic(ok ? "success" : "error");
    setN((x) => x + 1);
    if (ok) setRight((x) => x + 1);
    const s = { ...stats };
    const cur = s[trial.contrast.id] ?? { right: 0, total: 0 };
    s[trial.contrast.id] = { right: cur.right + (ok ? 1 : 0), total: cur.total + 1 };
    setStats(s);
    localStorage.setItem("sounds:stats", JSON.stringify(s));
    const key = trial.contrast.title;
    const [r0, t0] = session.current[key] ?? [0, 0];
    session.current[key] = [r0 + (ok ? 1 : 0), t0 + 1];
    if (n + 1 >= SESSION) {
      api.logSounds(session.current).catch(() => {});
      session.current = {};
    }
  };

  const restart = () => {
    session.current = {};
    setN(0);
    setRight(0);
    setTrial(null);
    setRunning(true);
    show(newTrial(pool));
  };

  // ---------- choose sounds ----------
  if (!running) {
    return (
      <>
        <h1>👂 Трудные звуки</h1>
        <p className="muted">
          Слушаешь слово разными голосами и выбираешь, какое прозвучало. Когда ухо начинает различать звуки, и
          произносить их становится легче. 5 минут в день достаточно.
        </p>
        <div className="label">Что тренируем (ничего не выбрано — всё вперемешку):</div>
        {CONTRASTS.map((c) => {
          const st = stats[c.id];
          return (
            <button
              key={c.id}
              className={`card sound-row ${chosen.has(c.id) ? "active" : ""}`}
              onClick={() =>
                setChosen((s) => {
                  const x = new Set(s);
                  if (x.has(c.id)) x.delete(c.id);
                  else x.add(c.id);
                  return x;
                })
              }
            >
              <div className="row between">
                <b>
                  {chosen.has(c.id) ? "✓ " : ""}
                  {c.title}
                </b>
                {st && st.total > 0 && <span className="muted small">{Math.round((100 * st.right) / st.total)}%</span>}
              </div>
              <div className="muted small">{c.hint}</div>
            </button>
          );
        })}
        <button className="primary big" onClick={restart}>
          Начать ({SESSION} слов)
        </button>
      </>
    );
  }

  // ---------- session done ----------
  if (n >= SESSION && picked !== null) {
    return (
      <div className="finish">
        <div className="big-emoji">{right / n >= 0.9 ? "🎯" : "👂"}</div>
        <h1>
          {right}/{n}
        </h1>
        <p className="muted">
          {right / n >= 0.9
            ? "Отлично различаешь. Можно переходить к другим звукам."
            : "Нормально, если сложно: различать начинаешь через несколько дней тренировки."}
        </p>
        <button className="primary big" onClick={restart}>
          Ещё {SESSION}
        </button>
        <button className="secondary big" onClick={() => setRunning(false)}>
          Выбрать звуки
        </button>
      </div>
    );
  }

  if (!trial) return <div className="loading">…</div>;
  const ok = picked === trial.answer;

  return (
    <>
      <div className="row between">
        <span className="muted">
          {Math.min(n + (picked === null ? 1 : 0), SESSION)}/{SESSION} · {trial.contrast.title}
        </span>
        <span className="muted">✅ {right}</span>
      </div>
      <div className="card center">
        <button
          className={`primary big speak-btn ${audio?.key === audioKey(word(trial), false, trial.voice) ? audio.phase : ""}`}
          onClick={() => play(trial)}
        >
          {audio?.key === audioKey(word(trial), false, trial.voice) && audio.phase === "loading" ? "⏳ Загружаю…" : "🔊 Послушать ещё раз"}
        </button>
        <div className="row gap">
          {trial.pair.map((w, i) => (
            <button
              key={w}
              className={`secondary grow big sound-choice ${
                picked === null ? "" : i === trial.answer ? "right" : picked === i ? "wrong" : ""
              }`}
              onClick={() => answer(i as 0 | 1)}
            >
              {w}
            </button>
          ))}
        </div>
        {picked !== null && (
          <>
            <div className={ok ? "ok" : "error"}>{ok ? "Верно!" : `Это было «${word(trial)}»`}</div>
            <div className="row gap center-row">
              {trial.pair.map((w) => (
                <button
                  key={w}
                  className={`secondary speak-btn ${audio?.key === audioKey(w, false, trial.voice) ? audio.phase : ""}`}
                  onClick={() => speak(w, false, trial.voice)}
                >
                  {audio?.key === audioKey(w, false, trial.voice) && audio.phase === "loading" ? "⏳" : "▶️"} {w}
                </button>
              ))}
            </div>
            {!ok && <div className="muted small">{trial.contrast.hint}</div>}
            <button className="primary big" onClick={() => next && show(next)}>
              Дальше
            </button>
          </>
        )}
      </div>
    </>
  );
}
