import { useEffect, useState } from "react";
import { api, type Analytics } from "../api";
import { Bars, Heatmap, RankBars, TrendLine } from "../charts";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const weekLabel = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });

function Retention({ name, r, target }: { name: string; r: { actual: number | null; n: number }; target: number }) {
  if (r.actual === null || r.n < 10) {
    return (
      <div className="ret-row">
        <span>{name}</span>
        <span className="muted small">мало данных ({r.n} из 10 повторений)</span>
      </div>
    );
  }
  const ok = r.actual >= target - 0.05;
  return (
    <div className="ret-row">
      <span>{name}</span>
      <div className="ret-track">
        <i style={{ width: pct(r.actual) }} />
        <b style={{ left: pct(target) }} title={`цель ${pct(target)}`} />
      </div>
      <span className={ok ? "ok" : "warn-text"}>
        {ok ? "✓" : "⚠"} {pct(r.actual)}
      </span>
    </div>
  );
}

export default function Progress() {
  const [a, setA] = useState<Analytics | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.analytics().then(setA).catch((e) => setError(e.message));
  }, []);
  if (error) return <div className="error">{error}</div>;
  if (!a) return <div className="loading">Считаю…</div>;

  const m = a.memory;
  const w = a.weekly;
  const labels = w.map((x) => weekLabel(x.week));
  const fl = a.fluency.filter((s) => s.wpm.length > 0);
  const forecastLabels = m.forecast.map((_, i) => (i === 0 ? "сегодня" : i === 13 ? "+13 дн" : `+${i}`));

  return (
    <>
      <h1>📈 Прогресс</h1>

      <div className="card">
        <div className="label">Что подсказывают данные</div>
        {a.insights.map((i, k) => (
          <div key={k} className={`insight ${i.kind}`}>
            {i.kind === "good" ? "👍" : i.kind === "warn" ? "⚠️" : "💡"} {i.text}
          </div>
        ))}
      </div>

      {/* ---------- memory ---------- */}
      <h2 className="section-title">🧠 Память</h2>
      <div className="stats">
        <div className="stat">
          <b>{m.long_term}</b>
          <span>в долгой памяти</span>
        </div>
        <div className="stat">
          <b>≈{m.recall_now.prod ?? 0}</b>
          <span>скажешь сейчас вслух</span>
        </div>
        <div className="stat">
          <b>
            {m.seen}/{m.phrases}
          </b>
          <span>фраз начато</span>
        </div>
      </div>
      <div className="card">
        <div className="label">Сколько вспоминаешь на повторениях (за 30 дней)</div>
        <Retention name="🗣 Речь" r={m.retention.prod} target={m.target} />
        <Retention name="👂 Понимание" r={m.retention.recog} target={m.target} />
        <p className="muted small">
          Цель — {pct(m.target)}: так интервалы растут быстрее всего при небольшой нагрузке. Сильно ниже — забываешь,
          и стоит брать меньше новых фраз. Сильно выше — можно брать больше.
          {m.retention.prod.predicted !== null &&
            m.retention.prod.actual !== null &&
            ` Алгоритм ожидал ${pct(m.retention.prod.predicted)} по речи, на деле ${pct(m.retention.prod.actual)}.`}
        </p>
      </div>
      <div className="card">
        <div className="label">Повторений по дням (прогноз на 2 недели)</div>
        <Bars values={m.forecast} labels={forecastLabels} />
      </div>

      {/* ---------- speaking (CAF) ---------- */}
      <h2 className="section-title">🗣 Речь</h2>
      <p className="muted small">
        Речь в исследованиях меряют по трём осям: <b>сложность</b> (длина реплик), <b>точность</b> (доля без ошибок) и{" "}
        <b>беглость</b> (темп и паузы). Тренды по неделям:
      </p>
      <div className="card">
        <div className="label">Точность: реплик в диалоге без ошибок</div>
        <TrendLine values={w.map((x) => x.error_free)} labels={labels} format={pct} min={0} max={1} />
      </div>
      <div className="card">
        <div className="label">Сложность: слов в реплике</div>
        <TrendLine values={w.map((x) => x.words_per_turn)} labels={labels} min={0} />
      </div>
      <div className="card">
        <div className="label">Беглость: темп монолога, слов/мин</div>
        {fl.length ? (
          <>
            <TrendLine
              values={fl.map((s) => s.wpm[0])}
              labels={fl.map((s) => weekLabel(s.date))}
              target={150}
              targetLabel="носители ~150"
              min={0}
            />
            <p className="muted small">
              Первый круг каждого монолога — темп «без разгона». Последний: {fl[fl.length - 1].wpm.join(" → ")} слов/мин
              по кругам.
            </p>
          </>
        ) : (
          <div className="chart-empty">Сделай «⏱ Монолог 60/45/30», и здесь появится темп</div>
        )}
      </div>
      <div className="card">
        <div className="label">Карточки «речь»: вспомнил вслух</div>
        <TrendLine values={w.map((x) => x.prod_retention)} labels={labels} format={pct} min={0} max={1} target={m.target} />
      </div>

      {/* ---------- mistakes ---------- */}
      <h2 className="section-title">✏️ Типичные ошибки (30 дней)</h2>
      <div className="card">
        {a.errors.categories.length ? (
          <>
            <RankBars
              rows={a.errors.categories.map((c) => ({
                label: c.label,
                value: c.count,
                text: String(c.count),
                note:
                  c.before > 0
                    ? c.count < c.before
                      ? `↓ было ${c.before} за прошлый месяц`
                      : c.count > c.before
                        ? `↑ было ${c.before} за прошлый месяц`
                        : undefined
                    : undefined,
              }))}
            />
            <p className="muted small">
              {a.errors.total} исправлений на {a.errors.turns} реплик.
            </p>
          </>
        ) : (
          <div className="chart-empty">Ошибки появятся после разговоров с ИИ</div>
        )}
      </div>

      {/* ---------- listening ---------- */}
      {a.sounds.length > 0 && (
        <>
          <h2 className="section-title">👂 Звуки на слух</h2>
          <div className="card">
            <RankBars
              max={1}
              rows={a.sounds.map((s) => ({
                label: s.contrast,
                value: s.accuracy ?? 0,
                text: pct(s.accuracy ?? 0),
                note:
                  s.last !== null && s.first !== null && s.last !== s.first
                    ? `было ${pct(s.first)} → стало ${pct(s.last)}`
                    : `${s.total} слов`,
              }))}
            />
          </div>
        </>
      )}

      {/* ---------- habit ---------- */}
      <h2 className="section-title">📅 Регулярность</h2>
      <div className="card">
        <Heatmap days={a.activity} />
      </div>
      <div className="card">
        <div className="label">Минут в неделю (примерно)</div>
        <Bars values={w.map((x) => x.minutes)} labels={labels} format={(v) => `${v} мин`} />
        <p className="muted small">Ориентир — 100–150 минут в неделю: 15–25 минут в день почти каждый день.</p>
      </div>
    </>
  );
}
