import { useState } from "react";
import type { NoteData } from "../api";

const EMPTY: NoteData = { en: "", ru: "", example_en: "", example_ru: "", tip: "" };

export default function NoteEditor({
  initial = EMPTY,
  onSave,
  onCancel,
  onDelete,
}: {
  initial?: NoteData;
  onSave: (n: NoteData) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [n, setN] = useState<NoteData>(initial);
  const field = (k: keyof NoteData, placeholder: string) => (
    <input value={n[k]} placeholder={placeholder} onChange={(e) => setN({ ...n, [k]: e.target.value })} />
  );
  return (
    <div className="card editor">
      {field("en", "Фраза на английском *")}
      {field("ru", "Перевод *")}
      {field("example_en", "Пример (англ.)")}
      {field("example_ru", "Пример (рус.)")}
      {field("tip", "Подсказка")}
      <div className="row">
        <button className="primary" disabled={!n.en.trim() || !n.ru.trim()} onClick={() => onSave(n)}>
          Сохранить
        </button>
        <button className="secondary" onClick={onCancel}>
          Отмена
        </button>
        {onDelete && (
          <button className="danger" onClick={onDelete}>
            Удалить
          </button>
        )}
      </div>
    </div>
  );
}
