import { useState } from "react";
import { api, type NoteData } from "../api";
import type { Nav } from "../App";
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

  const generate = async () => {
    if (topic.trim().length < 2) return;
    setBusy(true);
    setError("");
    try {
      const g = await api.generate(topic.trim(), count);
      setTitle(g.title);
      setNotes(g.notes);
      setSelected(new Set(g.notes.map((_, i) => i)));
      haptic("success");
    } catch (e) {
      setError((e as Error).message);
      haptic("error");
    } finally {
      setBusy(false);
    }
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
        <div className="sticky-bottom">
          <button className="primary big" disabled={busy || selected.size === 0} onClick={save}>
            {busy ? "Сохраняю…" : `Сохранить ${selected.size} фраз`}
          </button>
        </div>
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
        {IDEAS.map((idea) => (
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
      {error && <div className="error">{error}</div>}
      <button className="primary big" disabled={busy || topic.trim().length < 2} onClick={generate}>
        {busy ? "✨ ИИ составляет карточки… (~20–60 сек)" : "✨ Сгенерировать карточки"}
      </button>
      <button className="link" disabled={!topic.trim()} onClick={createEmpty}>
        или создать пустую колоду и добавить фразы вручную
      </button>
    </>
  );
}
