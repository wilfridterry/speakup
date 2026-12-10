import { useEffect, useRef, useState } from "react";
import { api, type DeckSummary, type Fluency } from "../api";
import { audioKey, toggleSpeak, useAudioState } from "../audio";
import { LevelBars } from "../components";
import { recordingSupported, useRecorder } from "../recorder";
import { haptic } from "../tg";

/** The 4/3/2 technique (Nation), shortened: the same talk three times, each time with less time.
 *  Repeating under time pressure moves phrases from "I know it" to "I can say it without thinking". */
const ROUNDS = [60, 45, 30];

type Task = { topic: string; phrases: string[] };
type Saved = { date: string; wpm: number[]; pauses: number[] };

const storeKey = (deckId?: number) => `monologue:${deckId ?? "free"}`;

function history(deckId?: number): Saved[] {
  try {
    return JSON.parse(localStorage.getItem(storeKey(deckId)) || "[]");
  } catch {
    return [];
  }
}

const perMinute = (f: Fluency) => (f.speaking_seconds > 0 ? (f.long_pauses / f.speaking_seconds) * 60 : 0);

export default function Monologue({ deckId: initialDeck }: { deckId?: number }) {
  const audio = useAudioState();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [deckId, setDeckId] = useState<number | undefined>(initialDeck);
  const [task, setTask] = useState<Task | null>(null);
  const [results, setResults] = useState<Fluency[]>([]);
  const sessionId = useRef("");
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const recorder = useRecorder(ROUNDS[0] * 1000 + 2000);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    api.decks().then(setDecks).catch(() => {});
    return () => window.clearInterval(timer.current);
  }, []);

  const round = results.length; // 0..3
  const seconds = ROUNDS[round];

  const start = async () => {
    setError("");
    setBusy(true);
    try {
      setTask(await api.monologue(deckId));
      setResults([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const record = async () => {
    if (!task) return;
    if (recorder.recording) {
      recorder.stop();
      return;
    }
    haptic("light");
    setError("");
    setLeft(seconds);
    const startedAt = Date.now();
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      const remaining = seconds - Math.floor((Date.now() - startedAt) / 1000);
      setLeft(Math.max(remaining, 0));
      if (remaining <= 0) {
        window.clearInterval(timer.current);
        haptic("success");
        recorder.stop();
      }
    }, 250);
    const blob = await recorder.start();
    window.clearInterval(timer.current);
    if (!blob) return;
    setBusy(true);
    try {
      if (round === 0) sessionId.current = `${Date.now()}`;
      const f = await api.fluency(blob, task.phrases, {
        round,
        seconds,
        sessionId: sessionId.current,
        topic: task.topic,
      });
      const all = [...results, f];
      setResults(all);
      if (all.length === ROUNDS.length) {
        const saved: Saved = {
          date: new Date().toISOString().slice(0, 10),
          wpm: all.map((r) => r.wpm),
          pauses: all.map((r) => Math.round(perMinute(r) * 10) / 10),
        };
        localStorage.setItem(storeKey(deckId), JSON.stringify([...history(deckId), saved].slice(-30)));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!recordingSupported()) {
    return <div className="error">Запись голоса здесь не поддерживается. Открой приложение в Telegram на телефоне.</div>;
  }

  // ---------- choose topic ----------
  if (!task) {
    const past = history(deckId);
    return (
      <>
        <h1>⏱ Монолог 60 → 45 → 30</h1>
        <p className="muted">
          Рассказываешь на одну тему три раза подряд: за 60, потом за 45, потом за 30 секунд. Содержание то же,
          говоришь быстрее. Так фразы из «знаю» переходят в «говорю не задумываясь».
        </p>
        <div className="label">Тема:</div>
        <div className="chips">
          {decks.map((d) => (
            <button key={d.id} className={`chip ${deckId === d.id ? "active" : ""}`} onClick={() => setDeckId(d.id)}>
              {d.title}
            </button>
          ))}
          <button className={`chip ${deckId === undefined ? "active" : ""}`} onClick={() => setDeckId(undefined)}>
            🗓 Мой день
          </button>
        </div>
        {past.length > 0 && (
          <p className="muted small">
            Прошлый раз ({past[past.length - 1].date}): {past[past.length - 1].wpm.join(" → ")} слов/мин.
          </p>
        )}
        {error && <div className="error">{error}</div>}
        <button className="primary big" disabled={busy} onClick={start}>
          {busy ? "…" : "Начать"}
        </button>
      </>
    );
  }

  // ---------- all rounds done ----------
  if (round === ROUNDS.length) {
    const [a, , c] = results;
    const growth = a.wpm ? Math.round(((c.wpm - a.wpm) / a.wpm) * 100) : 0;
    const past = history(deckId);
    const prev = past.length > 1 ? past[past.length - 2] : null;
    return (
      <>
        <h1>📈 Итог</h1>
        <div className="card">
          <table className="fluency">
            <thead>
              <tr>
                <th></th>
                <th>слов/мин</th>
                <th>паузы/мин</th>
                <th>фраз</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i}>
                  <td>{ROUNDS[i]} с</td>
                  <td>{r.wpm}</td>
                  <td>{perMinute(r).toFixed(1)}</td>
                  <td>
                    {r.used_phrases.length}/{task.phrases.length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            {growth > 0
              ? `🚀 Темп вырос на ${growth}% от первого круга к третьему.`
              : "Темп не вырос — в следующий раз попробуй говорить то же самое, а не придумывать новое."}
          </div>
          {prev && (
            <div className="muted small">
              Прошлый раз третий круг: {prev.wpm[2]} слов/мин, сейчас {c.wpm}.
            </div>
          )}
        </div>
        <p className="muted small">
          Ориентир: беглая разговорная речь носителей — около 150 слов в минуту. Не гонись за цифрой, важнее, что паузы
          становятся реже. Повтори эту же тему завтра: повтор задания — то, что по исследованиям ускоряет речь.
        </p>
        <button className="primary big" onClick={() => setResults([])}>
          🔁 Ещё раз ту же тему
        </button>
        <button className="secondary big" onClick={() => setTask(null)}>
          Другая тема
        </button>
      </>
    );
  }

  // ---------- a round ----------
  const last = results[round - 1];
  return (
    <>
      <h1>
        Круг {round + 1}/3 · {seconds} с
      </h1>
      <div className="card">
        <div className="label">Тема: {task.topic}</div>
        <div className="small">
          {round === 0
            ? "Говори без остановки. Ошибки не важны, важно не замолкать."
            : `То же самое, но за ${seconds} секунд. Не сокращай содержание — говори быстрее.`}
        </div>
        {task.phrases.length > 0 && (
          <>
            <div className="muted small">Постарайся вставить:</div>
            <div className="chips">
              {task.phrases.map((p) => (
                <button
                  key={p}
                  className={`chip small speak-btn ${audio?.key === audioKey(p) ? audio.phase : ""}`}
                  onClick={() => toggleSpeak(p)}
                >
                  {audio?.key === audioKey(p) && audio.phase === "loading" ? "⏳ " : ""}
                  {last?.used_phrases.includes(p) ? "✓ " : ""}
                  {p}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {last && !recorder.recording && (
        <div className="card small">
          <div>
            Круг {round}: <b>{last.wpm}</b> слов/мин, пауз: {last.long_pauses}, фраз: {last.used_phrases.length}/
            {task.phrases.length}
          </div>
          <div className="muted">Распознаватель услышал: «{last.transcript || "…"}»</div>
        </div>
      )}

      <div className="center">
        <button
          className={`primary mic-big mic ${recorder.recording ? "recording" : recorder.starting ? "starting" : ""}`}
          disabled={busy || recorder.starting}
          aria-pressed={recorder.recording}
          onClick={record}
        >
          {busy || recorder.starting ? "⏳" : recorder.recording ? `⏹ ${left}` : "🎙"}
        </button>
        {recorder.recording && <LevelBars level={recorder.level} />}
        <div className="muted small">
          {busy
            ? "Считаю темп…"
            : recorder.starting
              ? "Включаю микрофон…"
              : recorder.recording
                ? recorder.level < 0.05
                  ? "Не слышу, говори громче или ближе"
                  : "Говори! Нажми, если закончил(а) раньше"
                : "Нажми и начинай говорить"}
        </div>
      </div>
      {(error || recorder.error) && <div className="error">{error || recorder.error}</div>}
    </>
  );
}
