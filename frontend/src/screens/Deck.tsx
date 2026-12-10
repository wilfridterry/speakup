import { useEffect, useState } from "react";
import { api, type DeckFull, type NoteData } from "../api";
import type { Nav } from "../App";
import { speak } from "../audio";
import { attempt, confirm, haptic } from "../tg";
import NoteEditor from "./NoteEditor";

function Bar({ value, label }: { value?: number | null; label: string }) {
  const v = value ?? 0;
  const color = value == null ? "var(--hint)" : v >= 85 ? "var(--good)" : v >= 60 ? "var(--hard)" : "var(--again)";
  return (
    <div className="bar" title={`${label}: ${value == null ? "ещё не учил" : v + "%"}`}>
      <span>{label}</span>
      <div>
        <i style={{ width: `${value == null ? 0 : v}%`, background: color }} />
      </div>
    </div>
  );
}

export default function DeckScreen({ nav, id }: { nav: Nav; id: number }) {
  const [deck, setDeck] = useState<DeckFull | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [more, setMore] = useState<NoteData[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = () => api.deck(id).then(setDeck).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, [id]);

  if (error) return <div className="error">{error}</div>;
  if (!deck) return <div className="loading">Загрузка…</div>;

  const todo = deck.due + deck.new;

  const generateMore = async () => {
    setBusy(true);
    try {
      setMore((await api.generateMore(id, 10)).notes);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1>{deck.title}</h1>
      <div className="row gap">
        <button className="primary grow" disabled={todo === 0} onClick={() => nav.push({ name: "review", deckId: id })}>
          {todo ? `▶️ Учить (${todo})` : "✅ На сегодня всё"}
        </button>
        <button className="secondary grow" onClick={() => nav.push({ name: "practice", deckId: id })}>
          💬 Практика
        </button>
      </div>

      {more && (
        <div className="card">
          <div className="label">ИИ предлагает ещё {more.length} фраз:</div>
          {more.map((n, i) => (
            <div key={i} className="mini-note">
              <b>{n.en}</b> — {n.ru}
              <button className="link" onClick={() => setMore(more.filter((_, j) => j !== i))}>
                ✕
              </button>
            </div>
          ))}
          <div className="row">
            <button
              className="primary"
              disabled={adding}
              onClick={async () => {
                setAdding(true);
                if (await attempt(() => api.addNotes(id, more))) {
                  setMore(null);
                  haptic("success");
                  load();
                }
                setAdding(false);
              }}
            >
              {adding ? "…" : "Добавить все"}
            </button>
            <button className="secondary" onClick={() => setMore(null)}>
              Отмена
            </button>
          </div>
        </div>
      )}

      <div className="row between section-title">
        <h2>{deck.notes.length} фраз</h2>
        <div className="row">
          <button className="link" onClick={() => setEditing("new")}>
            + Своя
          </button>
          <button className="link" disabled={busy} onClick={generateMore}>
            {busy ? "…" : "✨ Ещё 10"}
          </button>
        </div>
      </div>

      {editing === "new" && (
        <NoteEditor
          onSave={async (n) => {
            if (await attempt(() => api.addNotes(id, [n]))) {
              setEditing(null);
              load();
            }
          }}
          onCancel={() => setEditing(null)}
        />
      )}

      {deck.notes.map((n) =>
        editing === n.id ? (
          <NoteEditor
            key={n.id}
            initial={n}
            onSave={async (v) => {
              if (await attempt(() => api.updateNote(n.id, v))) {
                setEditing(null);
                load();
              }
            }}
            onCancel={() => setEditing(null)}
            onDelete={async () => {
              if (await confirm("Удалить фразу и её прогресс?")) {
                if (await attempt(() => api.deleteNote(n.id))) {
                  setEditing(null);
                  load();
                }
              }
            }}
          />
        ) : (
          <div key={n.id} className="card note">
            <button className="icon" onClick={() => speak(n.en)}>
              🔊
            </button>
            <div className="note-body" onClick={() => setEditing(n.id)}>
              <div className="en">{n.en}</div>
              <div className="ru">{n.ru}</div>
              <div className="bars">
                <Bar value={n.progress?.recog} label="понимаю" />
                <Bar value={n.progress?.prod} label="говорю" />
              </div>
            </div>
          </div>
        ),
      )}

      <button
        className="danger link"
        onClick={async () => {
          if (await confirm(`Удалить колоду «${deck.title}» со всем прогрессом?`)) {
            if (await attempt(() => api.deleteDeck(id))) nav.pop();
          }
        }}
      >
        Удалить колоду
      </button>
    </>
  );
}
