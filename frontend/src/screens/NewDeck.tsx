import { useEffect, useState } from "react";
import { api, type DeckSummary, type NoteData } from "../api";
import type { Nav } from "../App";
import { DraftProgress, normTopic, useDraft } from "../draft";
import { haptic } from "../tg";
import NoteEditor from "./NoteEditor";

const IDEAS = [
  "Small talk с коллегами",
  "Собеседование на работу (IT)",
  "Аэропорт и отель",
  "Кафе и ресторан",
  "Daily stand-up и митинги",
  "Рассказать о себе и хобби",
  "Выразить мнение и не согласиться вежливо",
  "Поход к врачу",
];

export default function NewDeck({ nav }: { nav: Nav }) {
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState<NoteData[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<number | null>(null);
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const { draft, setDraft, error: draftError } = useDraft();

  useEffect(() => {
    api.decks().then(setDecks).catch(() => {});
  }, []);

  useEffect(() => {
    if (!draft) return;
    if (draft.status === "done" && notes === null) {
      setTopic(draft.topic);
      setTitle(draft.title);
      setNotes(draft.notes);
      setSelected(new Set(draft.notes.map((_, i) => i)));
      haptic("success");
    }
    if (draft.status === "error") {
      setTopic(draft.topic);
      setError(draft.error);
    }
  }, [draft?.status]);

  const taken = new Map<string, DeckSummary>();
  for (const d of decks) {
    taken.set(normTopic(d.topic || d.title), d);
    taken.set(normTopic(d.title), d);
  }
  const ideas = IDEAS.filter((idea) => !taken.has(normTopic(idea)));
  const existing = topic.trim() ? taken.get(normTopic(topic)) : undefined;

  const generate = async () => {
    if (topic.trim().length < 2 || busy) return;
    setBusy(true);
    setError("");
    try {
      if (draft && draft.status !== "running") await api.dropDraft();
      setDraft(await api.generate(topic.trim(), count));
    } catch (e) {
      setError((e as Error).message);
      haptic("error");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    await api.dropDraft().catch(() => {});
    setDraft(null);
  };

  const discard = async () => {
    await api.dropDraft().catch(() => {});
    setDraft(null);
    setNotes(null);
    setTitle("");
    setError("");
  };

  const save = async () => {
    if (!notes) return;
    setBusy(true);
    try {
      const chosen = notes.filter((_, i) => selected.has(i));
      const { id } = await api.createDeck(title || topic, topic, chosen);
      haptic("success");
      nav.replace({ name: "deck", id });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const createEmpty = async () => {
    if (!topic.trim() || busy) return;
    setBusy(true);
    try {
      const { id } = await api.createDeck(topic.trim().slice(0, 200), topic.trim(), []);
      nav.replace({ name: "deck", id });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  if (notes) {
    return (
      <>
        <input className="title-input" value={title} onChange={(e) => setTitle(e.target.value)} />
        <p className="muted">Отметь фразы, которые хочешь учить. Нажми на фразу, чтобы исправить.</p>
        {notes.map((n, i) =>
          editing === i ? (
            <NoteEditor
              key={i}
              initial={n}
              onSave={(v) => {
                setNotes(notes.map((x, j) => (j === i ? v : x)));
                setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <div key={i} className={`card note ${selected.has(i) ? "" : "off"}`}>
              <input
                type="checkbox"
                checked={selected.has(i)}
                onChange={() => {
                  const s = new Set(selected);
                  if (s.has(i)) s.delete(i);
                  else s.add(i);
                  setSelected(s);
                  haptic("select");
                }}
              />
              <div className="note-body" onClick={() => setEditing(i)}>
                <div className="en">{n.en}</div>
                <div className="ru">{n.ru}</div>
                <div className="example">{n.example_en}</div>
                {n.tip && <div className="tip">💡 {n.tip}</div>}
              </div>
            </div>
          ),
        )}
        {error && <div className="error">{error}</div>}
        <button className="link" disabled={busy} onClick={discard}>
          Выбросить и начать заново
        </button>
        <div className="sticky-bottom">
          <button className="primary big" disabled={busy || selected.size === 0} onClick={save}>
            {busy ? "Сохраняю…" : `Сохранить ${selected.size} фраз`}
          </button>
        </div>
      </>
    );
  }

  if (draft === undefined && !draftError) return <div className="loading">Загрузка…</div>;

  if (draft?.status === "running") {
    return (
      <>
        <h1>Новая тема</h1>
        <div className="card">
          <div className="label">{draft.topic}</div>
          <DraftProgress draft={draft} />
          <p className="muted small">
            Можно выйти и заниматься другим: колода продолжит готовиться, а на главном экране будет видно, когда
            она готова.
          </p>
        </div>
        <button className="secondary big" onClick={() => nav.pop()}>
          Пока позаниматься другим
        </button>
        <button className="link" onClick={cancel}>
          Отменить
        </button>
      </>
    );
  }

  return (
    <>
      <h1>Новая тема</h1>
      <p className="muted">
        Опиши ситуацию, в которой хочешь говорить. Чем конкретнее, тем полезнее фразы: «созвон с заказчиком
        про сроки проекта» лучше, чем «работа».
      </p>
      <textarea
        rows={3}
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        placeholder="Например: заказать кофе и поболтать с бариста"
      />
      <div className="chips">
        {ideas.map((idea) => (
          <button key={idea} className="chip" onClick={() => setTopic(idea)}>
            {idea}
          </button>
        ))}
      </div>
      <div className="row between">
        <span>Сколько фраз:</span>
        <div className="segmented">
          {[10, 20, 30].map((c) => (
            <button key={c} className={c === count ? "active" : ""} onClick={() => setCount(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>
      {existing && (
        <div className="card hint">
          <div>
            У тебя уже есть колода «{existing.title}». Новые фразы не повторят те, что ты уже учишь, но удобнее
            добавить их прямо туда.
          </div>
          <button className="secondary" onClick={() => nav.replace({ name: "deck", id: existing.id })}>
            Открыть «{existing.title}»
          </button>
        </div>
      )}
      {error && <div className="error">{error}</div>}
      <button className="primary big" disabled={busy || topic.trim().length < 2} onClick={generate}>
        {busy ? "Запускаю…" : "✨ Сгенерировать карточки"}
      </button>
      <button className="link" disabled={!topic.trim()} onClick={createEmpty}>
        или создать пустую колоду и добавить фразы вручную
      </button>
    </>
  );
}
