import { useEffect, useState } from "react";
import { api, type DeckSummary, type Me } from "../api";
import type { Nav } from "../App";
import { DraftProgress, useDraft } from "../draft";

export default function Home({ nav }: { nav: Nav }) {
  const [me, setMe] = useState<Me | null>(null);
  const [decks, setDecks] = useState<DeckSummary[] | null>(null);
  const [error, setError] = useState("");
  const [quick, setQuick] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickMsg, setQuickMsg] = useState("");
  const { draft } = useDraft();

  const load = () =>
    Promise.all([api.me(), api.decks()])
      .then(([m, d]) => {
        setMe(m);
        setDecks(d);
        // keep the user's timezone in sync for reminders and "today"
        const offset = -new Date().getTimezoneOffset();
        if (m.utc_offset_minutes !== offset) api.updateMe({ utc_offset_minutes: offset }).catch(() => {});
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  const addQuick = async () => {
    if (!quick.trim() || quickBusy) return;
    setQuickBusy(true);
    setQuickMsg("");
    try {
      const r = await api.fromText(quick.trim());
      setQuickMsg(`✅ ${r.note.en} — ${r.note.ru}`);
      setQuick("");
      load();
    } catch (e) {
      setQuickMsg(`😕 ${(e as Error).message}`);
    } finally {
      setQuickBusy(false);
    }
  };

  if (error) return <div className="error">Ошибка: {error}</div>;
  if (!me || !decks) return <div className="loading">Загрузка…</div>;

  const todo = me.counts.due + me.counts.new;
  const s = me.stats;

  return (
    <>
      <div className="row between">
        <h1>Привет{me.first_name ? `, ${me.first_name}` : ""}!</h1>
        <button className="icon" onClick={() => nav.push({ name: "settings" })} aria-label="Настройки">
          ⚙️
        </button>
      </div>

      <div className="stats clickable" onClick={() => nav.push({ name: "progress" })} title="Прогресс">
        <div className="stat">
          <b>{s.streak}🔥</b>
          <span>
            дней подряд
            {s.rest_days_left < 2 ? ` · 💤${s.rest_days_left}` : ""}
          </span>
        </div>
        <div className="stat">
          <b>{s.reviewed_today}</b>
          <span>сегодня{s.accuracy_today !== null ? ` · ${s.accuracy_today}%` : ""}</span>
        </div>
        <div className="stat">
          <b>
            {s.learned_phrases}/{s.total_phrases}
          </b>
          <span>фраз выучено</span>
        </div>
      </div>

      {s.active_days > 0 && (
        <p className="muted small center">
          Всего дней занятий: {s.active_days}. До 2 пропусков в неделю серию не обрывают
          {s.rest_days_left < 2 ? ` (осталось ${s.rest_days_left})` : ""}.
        </p>
      )}

      <div className="card hero">
        {todo > 0 ? (
          <>
            <div className="hero-counts">
              <span className="due">{me.counts.due} повторить</span>
              <span className="new">{me.counts.new} новых</span>
            </div>
            <button className="primary big" onClick={() => nav.push({ name: "review" })}>
              ▶️ Учить ({todo})
            </button>
            {me.counts.due > 0 && (
              <button className="link small" onClick={() => nav.push({ name: "review", quick: true })}>
                ⚡ Нет времени? Быстро, ~3 минуты (самое важное, без новых)
              </button>
            )}
          </>
        ) : (
          <div className="muted center">
            {s.total_phrases ? "🎉 На сегодня всё! Можно поговорить с ИИ." : "Создай первую колоду, чтобы начать."}
          </div>
        )}
        <button className="secondary big" onClick={() => nav.push({ name: "practice" })}>
          💬 Разговорная практика
        </button>
        <div className="row gap">
          <button className="secondary grow" onClick={() => nav.push({ name: "monologue" })}>
            ⏱ Монолог
          </button>
          <button className="secondary grow" onClick={() => nav.push({ name: "sounds" })}>
            👂 Трудные звуки
          </button>
        </div>
        <button className="link" onClick={() => nav.push({ name: "progress" })}>
          📈 Мой прогресс и выводы
        </button>
      </div>

      <div className="row between section-title">
        <h2>Колоды</h2>
        <button className="link" onClick={() => nav.push({ name: "new" })}>
          + Новая тема
        </button>
      </div>

      {draft?.status === "running" && (
        <button className="card draft-card" onClick={() => nav.push({ name: "new" })}>
          <div className="deck-title">{draft.topic}</div>
          <DraftProgress draft={draft} compact />
        </button>
      )}
      {draft?.status === "done" && (
        <button className="card draft-card ready" onClick={() => nav.push({ name: "new" })}>
          <div className="deck-title">✅ Колода готова: {draft.title}</div>
          <div className="deck-meta">
            <span>{draft.notes.length} фраз · посмотреть и сохранить</span>
          </div>
        </button>
      )}
      {draft?.status === "error" && (
        <button className="card draft-card" onClick={() => nav.push({ name: "new" })}>
          <div className="deck-title">😕 Не получилось: {draft.topic}</div>
          <div className="deck-meta">
            <span>{draft.error} · попробовать ещё раз</span>
          </div>
        </button>
      )}

      {decks.length === 0 && !draft && (
        <button className="card dashed" onClick={() => nav.push({ name: "new" })}>
          ✨ Выбери тему, и ИИ составит карточки
        </button>
      )}

      {decks.map((d) => (
        <button key={d.id} className="card deck" onClick={() => nav.push({ name: "deck", id: d.id })}>
          <div className="deck-title">{d.title}</div>
          <div className="deck-meta">
            <span>{d.size} фраз</span>
            {d.due > 0 && <span className="due">{d.due} повт.</span>}
            {d.new > 0 && <span className="new">{d.new} нов.</span>}
          </div>
        </button>
      ))}

      <div className="card">
        <div className="label">Быстро добавить фразу</div>
        <div className="row">
          <input
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
            placeholder="слово или фраза на англ. или рус."
            onKeyDown={(e) => e.key === "Enter" && addQuick()}
          />
          <button className="primary" disabled={quickBusy} onClick={addQuick}>
            {quickBusy ? "…" : "+"}
          </button>
        </div>
        {quickMsg && <div className="hint">{quickMsg}</div>}
      </div>
    </>
  );
}
