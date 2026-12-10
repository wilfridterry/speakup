import { useEffect, useRef, useState } from "react";
import { api, type Draft } from "./api";

const STAGES: [number, string][] = [
  [0.15, "Разбираю ситуацию"],
  [0.45, "Подбираю живые фразы"],
  [0.75, "Пишу примеры и подсказки"],
  [0.9, "Убираю то, что ты уже знаешь"],
  [1.01, "Почти готово"],
];

export function progressOf(elapsed: number, expected: number): number {
  if (expected <= 0) return 0;
  const f = elapsed / expected;
  if (f < 1) return 0.9 * f;
  return 0.9 + 0.09 * (1 - Math.exp(-(f - 1) * 2));
}

export function stageOf(progress: number): string {
  return (STAGES.find(([limit]) => progress < limit) ?? STAGES[STAGES.length - 1])[1];
}

export function normTopic(t: string): string {
  return t
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .split(" ")
    .filter(Boolean)
    .join(" ");
}

export function useDraft(enabled = true) {
  const [draft, setDraft] = useState<Draft | null | undefined>(undefined);
  const [error, setError] = useState("");
  const timer = useRef<number | undefined>(undefined);

  const load = async () => {
    try {
      const d = await api.draft();
      setDraft(d);
      setError("");
      return d;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  };

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const tick = async () => {
      const d = await load();
      if (alive && d?.status === "running") timer.current = window.setTimeout(tick, 1500);
    };
    tick();
    return () => {
      alive = false;
      window.clearTimeout(timer.current);
    };
  }, [enabled, draft?.id, draft?.status]);

  return { draft, setDraft, error, reload: load };
}

export function DraftProgress({ draft, compact = false }: { draft: Draft; compact?: boolean }) {
  const [now, setNow] = useState(Date.now());
  const fetched = useRef({ at: Date.now(), elapsed: draft.elapsed });

  useEffect(() => {
    fetched.current = { at: Date.now(), elapsed: draft.elapsed };
  }, [draft.elapsed]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  const elapsed = fetched.current.elapsed + (now - fetched.current.at) / 1000;
  const p = progressOf(elapsed, draft.expected);
  const left = Math.max(0, Math.round(draft.expected - elapsed));

  return (
    <div className={`draft-progress${compact ? " compact" : ""}`}>
      <div className="row between small">
        <span>✨ {stageOf(p)}…</span>
        <span className="muted">{left > 0 ? `~${left} сек` : "ещё чуть-чуть"}</span>
      </div>
      <div className="progress-track" role="progressbar" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${Math.round(p * 100)}%` }} />
      </div>
    </div>
  );
}
