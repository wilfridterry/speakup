import { useEffect, useRef, useState } from "react";
import {
  api,
  type ChatMessage,
  type DeckSummary,
  type PracticeContext,
  type Scenario,
  type SessionSummary,
  type Strictness,
  type TutorTurn,
} from "../api";
import { speak, toggleSpeak } from "../audio";
import { MicButton, RecordingStrip, RepeatAloud, SpeakButton, SpeakIcon, usePlaying } from "../components";
import { recordingSupported, useRecorder } from "../recorder";
import { haptic } from "../tg";

/** A chat bubble. For the learner's messages: the tutor's feedback, and the first try if they fixed it. */
type Bubble = ChatMessage & { fb?: TutorTurn; phase?: "hint" | "done"; firstTry?: string };
type Mode = "task" | "free";

const STRICTNESS: [Strictness, string, string][] = [
  ["gentle", "😌 Мягко", "только ошибки, мешающие понять"],
  ["normal", "🙂 Обычно", "до 2 исправлений, сначала подсказка"],
  ["strict", "🧐 Строго", "до 3 исправлений, включая естественность"],
];

const plain = (h: Bubble[]): ChatMessage[] => h.slice(-30).map(({ role, content }) => ({ role, content }));

function recentTitles(deckId?: number): string[] {
  try {
    return JSON.parse(localStorage.getItem(`scenarios:${deckId ?? "free"}`) || "[]");
  } catch {
    return [];
  }
}

function rememberTitle(deckId: number | undefined, title: string) {
  const list = [title, ...recentTitles(deckId).filter((t) => t !== title)].slice(0, 10);
  localStorage.setItem(`scenarios:${deckId ?? "free"}`, JSON.stringify(list));
}

export default function Practice({ deckId: initialDeck }: { deckId?: number }) {
  const [deckId, setDeckId] = useState<number | undefined>(initialDeck);
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [freeTopic, setFreeTopic] = useState("");
  const [mode, setMode] = useState<Mode>("task");
  const [strictness, setStrictness] = useState<Strictness>(
    (localStorage.getItem("strictness") as Strictness) || "normal",
  );
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceSend, setVoiceSend] = useState(localStorage.getItem("voiceSend") === "1");

  const [stage, setStage] = useState<"setup" | "chat" | "summary">("setup");
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [msgs, setMsgs] = useState<Bubble[]>([]);
  const [hintAt, setHintAt] = useState<number | null>(null); // the learner's message waiting for a self-fix
  const [pendingReply, setPendingReply] = useState("");
  const [goalDone, setGoalDone] = useState(false);
  const [summary, setSummary] = useState<SessionSummary | null>(null);

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recorder = useRecorder(60000);
  const [transcribing, setTranscribing] = useState(false);

  const ctx: PracticeContext = {
    deckId,
    topic: deckId ? undefined : freeTopic.trim() || undefined,
    scenario,
    strictness,
  };

  useEffect(() => {
    api.decks().then(setDecks).catch(() => {});
  }, []);

  useEffect(() => {
    if (stage === "chat") endRef.current?.scrollIntoView({ behavior: "smooth" });
    else window.scrollTo(0, 0);
  }, [msgs, busy, stage]);

  const say = (text: string) => {
    if (autoSpeak) speak(text);
  };

  // Speak your answer: Whisper turns it into text, you can fix it before sending
  const voice = async () => {
    if (recorder.recording) {
      haptic("light");
      recorder.stop();
      return;
    }
    haptic("light");
    const blob = await recorder.start();
    if (!blob) return;
    setTranscribing(true);
    try {
      const { text } = await api.transcribe(blob);
      if (!text) return;
      if (voiceSend) send(input ? `${input} ${text}` : text);
      else setInput((prev) => (prev ? `${prev} ${text}` : text));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTranscribing(false);
    }
  };

  const turn = async (history: Bubble[], sc: Scenario | null, retry = false) => {
    setBusy(true);
    setError("");
    try {
      const t = await api.practice(plain(history), { ...ctx, scenario: sc }, retry);
      const updated = [...history];
      const i = updated.length - 1;
      const last = updated[i];
      if (last?.role === "user" && t.hint_ru && !retry) {
        // first let them find and fix the mistake themselves; the reply waits
        updated[i] = { ...last, fb: t, phase: "hint" };
        setMsgs(updated);
        setHintAt(i);
        setPendingReply(t.reply);
        haptic("light");
      } else {
        if (last?.role === "user") {
          updated[i] = { ...last, fb: t, phase: "done" };
          haptic(t.corrections.length ? "error" : "success");
        }
        setMsgs([...updated, { role: "assistant", content: t.reply }]);
        say(t.reply);
      }
      if (t.goal_done && sc) setGoalDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const begin = async (sameScenario = false) => {
    setError("");
    setMsgs([]);
    setHintAt(null);
    setPendingReply("");
    setGoalDone(false);
    setSummary(null);
    setStage("chat");
    if (mode === "free") {
      setScenario(null);
      turn([], null);
      return;
    }
    let sc = sameScenario ? scenario : null;
    if (!sc) {
      setBusy(true);
      try {
        sc = await api.scenario(ctx.deckId, ctx.topic, recentTitles(deckId));
        rememberTitle(deckId, sc.title_ru);
        setScenario(sc);
      } catch (e) {
        setError((e as Error).message);
        setStage("setup");
        return;
      } finally {
        setBusy(false);
      }
    }
    setMsgs([{ role: "assistant", content: sc.opening_line }]);
    say(sc.opening_line);
  };

  const send = (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy) return;
    setInput("");
    if (hintAt !== null) {
      // the second attempt replaces the faulty message
      const history: Bubble[] = [
        ...msgs.slice(0, hintAt),
        { role: "user", content: text, firstTry: msgs[hintAt].content },
      ];
      setHintAt(null);
      setPendingReply("");
      setMsgs(history);
      turn(history, scenario, true);
      return;
    }
    const history: Bubble[] = [...msgs, { role: "user", content: text }];
    setMsgs(history);
    turn(history, scenario);
  };

  const fixMyself = (text: string) => {
    setInput(text);
    inputRef.current?.focus();
  };

  const reveal = () => {
    if (hintAt === null) return;
    const updated = msgs.map((m, i) => (i === hintAt ? { ...m, phase: "done" as const } : m));
    setMsgs([...updated, { role: "assistant", content: pendingReply }]);
    say(pendingReply);
    setHintAt(null);
    setPendingReply("");
  };

  const finish = async () => {
    if (!msgs.some((m) => m.role === "user")) {
      setStage("setup");
      return;
    }
    setBusy(true);
    setError("");
    try {
      setSummary(await api.summary(plain(msgs), ctx));
      setStage("summary");
      haptic("success");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // AI turns the phrase into a full card (translation, example) in the "Inbox" deck
  const saveCard = async (en: string) => {
    setSaved((s) => new Set(s).add(en));
    try {
      await api.fromText(en);
      haptic("success");
    } catch (e) {
      setSaved((s) => {
        const n = new Set(s);
        n.delete(en);
        return n;
      });
      setError((e as Error).message);
    }
  };

  const saveButton = (en: string) => (
    <button className="link small" disabled={saved.has(en)} onClick={() => saveCard(en)}>
      {saved.has(en) ? "✓ в карточках" : "+ в карточки"}
    </button>
  );

  const usedPhrases = new Set(
    msgs.flatMap((m) => (m.phase === "done" ? (m.fb?.used_target_phrases ?? []) : [])).map((p) => p.toLowerCase()),
  );

  // ---------- setup ----------
  if (stage === "setup") {
    return (
      <>
        <h1>💬 Разговорная практика</h1>
        <div className="chips">
          <button className={`chip ${mode === "task" ? "active" : ""}`} onClick={() => setMode("task")}>
            🎭 Ролевое задание
          </button>
          <button className={`chip ${mode === "free" ? "active" : ""}`} onClick={() => setMode("free")}>
            💬 Свободный разговор
          </button>
        </div>
        <p className="muted small">
          {mode === "task"
            ? "ИИ придумает ситуацию с целью (договориться, заказать, перенести встречу) и выберет 3–5 твоих фраз, которые там пригодятся. Так учиться говорить эффективнее, чем в свободной болтовне."
            : "Просто разговор на тему. ИИ подталкивает использовать фразы из колоды."}
        </p>

        <div className="label">Тема:</div>
        <div className="chips">
          {decks.map((d) => (
            <button key={d.id} className={`chip ${deckId === d.id ? "active" : ""}`} onClick={() => setDeckId(d.id)}>
              {d.title}
            </button>
          ))}
          <button className={`chip ${deckId === undefined ? "active" : ""}`} onClick={() => setDeckId(undefined)}>
            🎲 Своя тема
          </button>
        </div>
        {deckId === undefined && (
          <input
            value={freeTopic}
            onChange={(e) => setFreeTopic(e.target.value)}
            maxLength={500}
            placeholder="о чём поговорим? (можно оставить пустым)"
          />
        )}

        <div className="label">Исправления:</div>
        <div className="chips">
          {STRICTNESS.map(([code, name]) => (
            <button
              key={code}
              className={`chip ${strictness === code ? "active" : ""}`}
              onClick={() => {
                setStrictness(code);
                localStorage.setItem("strictness", code);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <p className="muted small">{STRICTNESS.find((s) => s[0] === strictness)?.[2]}</p>

        <label className="row">
          <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} />
          Озвучивать ответы ИИ
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={voiceSend}
            onChange={(e) => {
              setVoiceSend(e.target.checked);
              localStorage.setItem("voiceSend", e.target.checked ? "1" : "0");
            }}
          />
          Отправлять голосовой ответ сразу, без правки
        </label>
        <p className="hint">
          🎙 Отвечай голосом: нажми микрофон, скажи фразу, нажми ⏹.{" "}
          {voiceSend
            ? "Ответ уйдёт сразу — как в живом разговоре, где нельзя переписать сказанное."
            : "Текст появится в поле, его можно поправить перед отправкой."}{" "}
          Так ты тренируешь именно речь, а не письмо.
        </p>
        {error && <div className="error">{error}</div>}
        <button className="primary big" onClick={() => begin()}>
          Начать
        </button>
      </>
    );
  }

  // ---------- summary ----------
  if (stage === "summary" && summary) {
    return (
      <>
        <h1>📋 Разбор</h1>
        {scenario && (
          <div className={`card goal ${summary.goal_achieved ? "ok" : ""}`}>
            <b>{scenario.title_ru}</b>
            <div>{summary.goal_achieved ? "🎯 Цель достигнута" : "⏳ Цель пока не достигнута"}</div>
          </div>
        )}
        <div className="card">
          <div>👏 {summary.praise_ru}</div>
          {summary.used_phrases.length > 0 && (
            <div className="ok small">⭐ Использовал(а): {summary.used_phrases.join(", ")}</div>
          )}
          {summary.missed_phrases.length > 0 && (
            <div className="muted small">Не пригодились: {summary.missed_phrases.join(", ")}</div>
          )}
        </div>

        {summary.mistakes.length > 0 && (
          <>
            <div className="label">Главные ошибки</div>
            {summary.mistakes.map((c, i) => (
              <div key={i} className="correction">
                <s>{c.original}</s> → <b>{c.corrected}</b>
                <div className="muted">{c.explanation_ru}</div>
                <div className="row wrap">
                  <RepeatAloud text={c.corrected} />
                  {saveButton(c.corrected)}
                </div>
              </div>
            ))}
          </>
        )}

        {summary.phrases_to_learn.length > 0 && (
          <>
            <div className="label">Фразы, которых не хватало</div>
            {summary.phrases_to_learn.map((p) => (
              <div key={p} className="card row between">
                <span>
                  <b>{p}</b> <SpeakButton text={p} />
                </span>
                {saveButton(p)}
              </div>
            ))}
          </>
        )}

        <div className="hint">💡 В следующий раз: {summary.next_tip_ru}</div>
        {error && <div className="error">{error}</div>}
        {scenario && (
          <>
            <button className="primary big" onClick={() => begin(true)}>
              🔁 Пройти это задание ещё раз
            </button>
            <p className="muted small center">
              Повтор той же ситуации — самый надёжный способ заговорить быстрее и увереннее.
            </p>
          </>
        )}
        <button className="secondary big" onClick={() => begin(false)}>
          {mode === "task" ? "🎭 Новое задание" : "💬 Новый разговор"}
        </button>
        <button className="link" onClick={() => setStage("setup")}>
          Настройки практики
        </button>
      </>
    );
  }

  // ---------- chat ----------
  return (
    <div className="chat">
      {scenario && (
        <div className="card scenario">
          <div className="row between">
            <b>{scenario.title_ru}</b>
            {goalDone && <span className="badge good">🎯 цель</span>}
          </div>
          <div className="small">{scenario.situation_ru}</div>
          <div className="small">
            <b>Цель:</b> {scenario.goal_ru}
          </div>
          {scenario.target_phrases.length > 0 && (
            <div className="chips">
              {scenario.target_phrases.map((p) => (
                <span key={p} className={`chip small ${usedPhrases.has(p.toLowerCase()) ? "active" : ""}`}>
                  {usedPhrases.has(p.toLowerCase()) ? "✓ " : ""}
                  {p}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="messages">
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.firstTry && (
              <div className="muted small">
                было: <s>{m.firstTry}</s>
              </div>
            )}
            {m.role === "assistant" ? (
              <AssistantBubble text={m.content} />
            ) : (
              <div className="bubble">{m.content}</div>
            )}
            {m.role === "user" && m.fb && m.phase === "hint" && (
              <div className="feedback">
                <div className="hint-box">
                  🤔 {m.fb.hint_ru}
                  <div className="row">
                    <button className="link small" onClick={() => fixMyself(m.content)}>
                      ✏️ Исправлю сам(а)
                    </button>
                    <button className="link small" onClick={reveal}>
                      👀 Показать ответ
                    </button>
                  </div>
                </div>
              </div>
            )}
            {m.role === "user" && m.fb && m.phase === "done" && (
              <div className="feedback">
                {m.fb.corrections.length === 0 && !m.fb.better_way && (
                  <div className="ok">{m.firstTry ? "✅ Исправил(а) сам(а)!" : "✅ Отлично!"}</div>
                )}
                {m.fb.used_target_phrases.length > 0 && (
                  <div className="ok">⭐ Использовал(а): {m.fb.used_target_phrases.join(", ")}</div>
                )}
                {m.fb.corrections.map((c, j) => (
                  <div key={j} className="correction">
                    <s>{c.original}</s> → <b>{c.corrected}</b>
                    <div className="muted">{c.explanation_ru}</div>
                    <div className="row wrap">
                      <RepeatAloud text={c.corrected} />
                      {saveButton(c.corrected)}
                    </div>
                  </div>
                ))}
                {m.fb.better_way && (
                  <div className="correction">
                    💬 Естественнее: <b>{m.fb.better_way}</b> <SpeakButton text={m.fb.better_way} />
                    <div className="row wrap">
                      <RepeatAloud text={m.fb.better_way} />
                      {saveButton(m.fb.better_way)}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="msg assistant">
            <div className="bubble typing">…</div>
          </div>
        )}
        {error && <div className="error">{error}</div>}
        {goalDone && hintAt === null && !busy && (
          <div className="card goal ok">
            <div>🎯 Цель достигнута! Можно продолжить разговор или подвести итог.</div>
            <button className="primary" onClick={finish}>
              🏁 Завершить и разобрать
            </button>
          </div>
        )}
        <div ref={endRef} />
      </div>
      {recorder.error && <div className="error small">{recorder.error}</div>}
      <div className="composer">
        <RecordingStrip recorder={recorder} hint="Говори, потом нажми ⏹" />
        {transcribing && <div className="recording-strip">⏳ Распознаю, что ты сказал(а)…</div>}
        <div className="composer-row">
        {recordingSupported() && (
          <MicButton
            recorder={recorder}
            busy={transcribing}
            disabled={busy}
            onClick={voice}
            className="secondary"
            label="🎙"
            compact
          />
        )}
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            recorder.recording
              ? "Говори… нажми ⏹, когда закончишь"
              : hintAt !== null
                ? "Исправь и отправь ещё раз"
                : "Ответь по-английски"
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className="primary" disabled={busy || !input.trim()} onClick={() => send()}>
          ➤
        </button>
        <button className="secondary end-btn" disabled={busy} onClick={finish} title="Завершить и разобрать">
          🏁
        </button>
        </div>
      </div>
    </div>
  );
}

function AssistantBubble({ text }: { text: string }) {
  const playing = usePlaying(text);
  return (
    <div className={`bubble tappable ${playing ? "playing" : ""}`} onClick={() => toggleSpeak(text)}>
      {text}
      <SpeakIcon text={text} />
    </div>
  );
}
