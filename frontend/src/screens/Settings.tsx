import { useEffect, useState } from "react";
import { api, type Me } from "../api";
import { attempt, fullscreenSupported, fullscreenWanted, haptic, setFullscreen, showError } from "../tg";
import { getTheme, setTheme, type Theme } from "../theme";

const LEVELS: [string, string][] = [
  ["A1", "Начальный"],
  ["A2", "Элементарный"],
  ["B1", "Средний"],
  ["B2", "Выше среднего"],
  ["C1", "Продвинутый"],
  ["C2", "Свободный"],
];

const THEMES: [Theme, string][] = [
  ["auto", "Как в Telegram"],
  ["light", "☀️ Светлая"],
  ["dark", "🌙 Тёмная"],
];

export default function Settings() {
  const [me, setMe] = useState<Me | null>(null);
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const [fullscreen, setFs] = useState(fullscreenWanted());
  useEffect(() => {
    api.me().then(setMe).catch(showError);
  }, []);
  if (!me) return <div className="loading">Загрузка…</div>;

  const update = async (patch: Partial<Me>) => {
    const before = me;
    setMe({ ...me, ...patch });
    const ok = await attempt(() =>
      api.updateMe({ ...patch, reminder_hour: patch.reminder_hour === null ? -1 : patch.reminder_hour }),
    );
    if (ok) haptic("select");
    else setMe(before);
  };

  return (
    <>
      <h1>⚙️ Настройки</h1>
      <div className="label">Мой уровень английского</div>
      <p className="muted">ИИ подбирает фразы чуть выше этого уровня.</p>
      <div className="chips">
        {LEVELS.map(([code, name]) => (
          <button key={code} className={`chip ${me.level === code ? "active" : ""}`} onClick={() => update({ level: code })}>
            {code} · {name}
          </button>
        ))}
      </div>

      <div className="label">Тема</div>
      <div className="chips">
        {THEMES.map(([code, name]) => (
          <button
            key={code}
            className={`chip ${theme === code ? "active" : ""}`}
            onClick={() => {
              setTheme(code);
              setThemeState(code);
              haptic("select");
            }}
          >
            {name}
          </button>
        ))}
      </div>

      {fullscreenSupported() && (
        <label className="row">
          <input
            type="checkbox"
            checked={fullscreen}
            onChange={(e) => {
              setFullscreen(e.target.checked);
              setFs(e.target.checked);
              haptic("select");
            }}
          />
          Во весь экран
        </label>
      )}

      <div className="label">Напоминание в Telegram</div>
      <select
        value={me.reminder_hour ?? -1}
        onChange={(e) => {
          const v = Number(e.target.value);
          update({ reminder_hour: v < 0 ? null : v });
        }}
      >
        <option value={-1}>Выключено</option>
        {Array.from({ length: 24 }, (_, h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, "0")}:00
          </option>
        ))}
      </select>

      <div className="card">
        <div className="label">Как это работает</div>
        <p className="muted small">
          Каждая фраза превращается в 2 карточки: <b>👂 понимание</b> (англ → рус) и <b>🗣 речь</b> (рус → англ,
          отвечаешь вслух). Карточка «речь» открывается на следующий день после первой встречи с фразой.
          Интервалы рассчитывает алгоритм <b>FSRS</b>: он показывает карточку тогда, когда ты вот-вот её забудешь.
          Отвечай честно: «Не вспомнил» вернёт карточку через минуту.
        </p>
      </div>
    </>
  );
}
