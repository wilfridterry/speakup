import { useEffect, useRef, useState } from "react";
import { api, type QueueItem, type SpeechCheck } from "../api";
import type { Nav } from "../App";
import { audioKey, prefetch, speak, toggleSpeak, useAudioState } from "../audio";
import { MicButton, RecordingStrip, SpeakButton, SpeakIcon, SpeechResult } from "../components";
import { recordingSupported, useRecorder } from "../recorder";
import { haptic } from "../tg";

const BUTTONS = [
  { rating: 1, label: "Не вспомнил", cls: "again" },
  { rating: 2, label: "С трудом", cls: "hard" },
  { rating: 3, label: "Вспомнил", cls: "good" },
  { rating: 4, label: "Легко", cls: "easy" },
];

// a card still in its learning steps comes back after this many other cards
const REINSERT_AFTER = 4;

export default function Review({ nav, deckId, quick }: { nav: Nav; deckId?: number; quick?: boolean }) {
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const [again, setAgain] = useState(0);
  const [error, setError] = useState("");
  const [check, setCheck] = useState<SpeechCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const [myRec, setMyRec] = useState<string | null>(null);
  const shownAt = useRef(Date.now());
  const audio = useAudioState();
  const recorder = useRecorder(15000);
  const canRecord = recordingSupported();

  const load = () =>
    api
      .queue(deckId, quick)
      .then((q) => {
        setQueue(q);
        q.slice(0, 3).forEach((it) => prefetch(it.note.en));
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  const item = queue?.[0];

  useEffect(() => {
    if (!item) return;
    recorder.stop();
    setRevealed(false);
    setCheck(null);
    setCheckError("");
    setChecking(false);
    setMyRec((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
    shownAt.current = Date.now();
    // Recognition: hear the phrase first. Production: you must say it yourself, so no audio yet.
    if (item.direction === "recog") speak(item.note.en);
    queue?.slice(1, 3).forEach((it) => prefetch(it.note.en));
  }, [item?.card_id, done]);

  const reveal = () => {
    if (!item) return;
    setRevealed(true);
    haptic("light");
    if (item.direction === "prod") speak(item.note.en);
  };

  /** Record the answer, recognize it, compare with the phrase. */
  const currentCard = useRef<number | undefined>(undefined);
  currentCard.current = item?.card_id;

  const sayIt = async () => {
    if (!item) return;
    if (recorder.recording) {
      haptic("light");
      recorder.stop();
      return;
    }
    const cardId = item.card_id;
    haptic("light");
    const blob = await recorder.start();
    // the user may have moved on while recording/recognizing: drop stale results
    if (!blob || currentCard.current !== cardId) return;
    setChecking(true);
    setCheckError("");
    setMyRec(URL.createObjectURL(blob));
    try {
      const r = await api.checkSpeech(blob, { cardId });
      if (currentCard.current !== cardId) return;
      setCheck(r);
      haptic(r.score >= 95 ? "success" : r.score >= 70 ? "light" : "error");
      setRevealed((was) => {
        if (!was && item.direction === "prod") speak(item.note.en);
        return true;
      });
    } catch (e) {
      if (currentCard.current === cardId) setCheckError((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  const answer = async (rating: number) => {
    if (!item || !queue || checking || recorder.recording) return;
    haptic(rating === 1 ? "error" : "select");
    const rest = queue.slice(1);
    setQueue(rest);
    setDone((d) => d + 1);
    if (rating === 1) setAgain((a) => a + 1);
    try {
      const r = await api.answer(item.card_id, rating, Date.now() - shownAt.current, item.reps);
      if (r.again && !quick) {
        // learning step (minutes away): show it again a few cards later, not right now
        const again = r.again;
        setQueue((q) => {
          const cur = (q ?? []).filter((c) => c.card_id !== again.card_id);
          const at = Math.min(REINSERT_AFTER, cur.length);
          return [...cur.slice(0, at), again, ...cur.slice(at)];
        });
        return;
      }
    } catch (e) {
      setError((e as Error).message);
    }
    if (rest.length === 0 && !quick) load(); // pick up learning steps that became due elsewhere
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!revealed && (e.key === " " || e.key === "Enter")) reveal();
      else if (revealed && ["1", "2", "3", "4"].includes(e.key)) answer(Number(e.key));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (error) return <div className="error">{error}</div>;
  if (!queue) return <div className="loading">Загрузка…</div>;

  if (!item) {
    return (
      <div className="finish">
        <div className="big-emoji">🎉</div>
        <h1>Готово!</h1>
        {done > 0 && (
          <p className="muted">
            Карточек: {done}. Правильно с первого раза: {Math.round((100 * (done - again)) / done)}%.
          </p>
        )}
        {quick ? (
          <p>✅ День засчитан. Самое срочное повторено, остальное подождёт до следующего раза.</p>
        ) : (
          <p>Теперь самое полезное: используй эти фразы в живом диалоге.</p>
        )}
        <button className="primary big" onClick={() => nav.replace({ name: "practice", deckId })}>
          💬 Поговорить с ИИ
        </button>
        <button className="secondary big" onClick={nav.pop}>
          На главную
        </button>
      </div>
    );
  }

  const n = item.note;
  const prod = item.direction === "prod";
  const frontPlaying =
    audio?.phase === "playing" && (audio.key === audioKey(n.en) || audio.key === audioKey(n.en, true));
  const suggested = check?.suggested_rating;

  const micButton = (label: string, cls: string) => (
    <MicButton recorder={recorder} busy={checking} onClick={sayIt} className={cls} label={label} />
  );

  return (
    <div className="review">
      <div className="review-top">
        <span className="muted">{item.deck_title}</span>
        <span className="muted">
          {item.is_new && <span className="badge">новая</span>} осталось {queue.length}
        </span>
      </div>

      <div className="flash">
        <div className="direction">{prod ? "🗣 Скажи по-английски вслух" : "👂 Что это значит?"}</div>
        {prod ? (
          <div className="front">{n.ru}</div>
        ) : (
          <>
            <div className={`front en tappable ${frontPlaying ? "playing" : ""}`} onClick={() => toggleSpeak(n.en)}>
              {n.en}
              <SpeakIcon text={n.en} />
            </div>
            <div className="row center-row">
              <SpeakButton text={n.en} slow className="secondary small" label="медленно" />
            </div>
          </>
        )}
        {!revealed && (
          <div className="how muted small">
            {prod
              ? "Вспомни, как это сказать, и произнеси вслух целиком, даже если не уверен(а)."
              : item.is_new
                ? "Новая фраза. Послушай, повтори вслух за диктором и попробуй угадать смысл. Потом открой перевод."
                : "Вспомни значение про себя, потом открой перевод и честно оцени, вспомнил(а) ли."}
          </div>
        )}

        {revealed && (
          <div className="back">
            <hr />
            {prod ? (
              <div className="answer en">
                {n.en}{" "}
                <SpeakButton text={n.en} />
                <SpeakButton text={n.en} slow />
              </div>
            ) : (
              <div className="answer">{n.ru}</div>
            )}
            {check && <SpeechResult check={check} phrase={n.en} myRecording={myRec} />}
            {checkError && <div className="error small">{checkError}</div>}
            {n.example_en && (
              <div className="example tappable" onClick={() => toggleSpeak(n.example_en)}>
                <div>
                  {n.example_en}
                  <SpeakIcon text={n.example_en} />
                </div>
                <div className="muted">{n.example_ru}</div>
              </div>
            )}
            {n.tip && <div className="tip">💡 {n.tip}</div>}
            {canRecord && micButton(check ? "🎙 Ещё раз" : "🎙 Повторить вслух и проверить", "secondary")}
          </div>
        )}
      </div>

      {recorder.error && <div className="error small">{recorder.error}</div>}

      <div className="answer-bar">
        <RecordingStrip recorder={recorder} hint="Говори, потом нажми «Готово»" />
        {!revealed ? (
          prod && canRecord ? (
            <>
              {micButton("🎙 Сказать", "primary big")}
              <button className="link small skip" disabled={checking || recorder.recording} onClick={reveal}>
                не могу говорить сейчас — показать ответ
              </button>
            </>
          ) : (
            <button className="primary big" onClick={reveal}>
              {prod ? "Я сказал(а) — проверить" : "Показать перевод"}
            </button>
          )
        ) : (
          <>
            {suggested && <div className="muted small center">Подсказка по произношению выделена ✨</div>}
            <div className="grades">
              {BUTTONS.map((b) => (
                <button
                  key={b.rating}
                  className={`grade ${b.cls} ${suggested === b.rating ? "suggested" : ""}`}
                  disabled={checking || recorder.recording}
                  onClick={() => answer(b.rating)}
                >
                  <small>{item.intervals[String(b.rating)]}</small>
                  {b.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
