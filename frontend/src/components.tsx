import { useState } from "react";
import { api, type SpeechCheck } from "./api";
import { audioKey, playUrl, recordingKey, toggleSpeak, useAudioState } from "./audio";
import { recordingSupported, useRecorder } from "./recorder";
import { haptic } from "./tg";

export function SpeechResult({
  check,
  phrase,
  myRecording,
}: {
  check: SpeechCheck;
  phrase: string;
  myRecording?: string | null;
}) {
  const color = check.score >= 95 ? "var(--good)" : check.score >= 70 ? "var(--hard)" : "var(--again)";
  return (
    <div className="speech-result">
      <div className="score" style={{ color }}>
        {check.score >= 95 ? "🎯" : check.score >= 70 ? "👍" : "🔁"} {check.score}%
      </div>
      <div className="spoken-words">
        {check.words.map((w, i) => (
          <span key={i} className={`sw ${w.status}`} title={w.heard ? `услышал: ${w.heard}` : undefined}>
            {w.text}
            {w.heard && <small> ({w.heard})</small>}
          </span>
        ))}
      </div>
      <div className="muted small">
        Распознаватель услышал: «{check.transcript || "…тишина…"}»
        {check.score < 95 && " — он иногда ошибается, сверь со своей записью."}
      </div>
      {check.words.some((w) => w.status === "unclear") && (
        <div className="muted small">Подчёркнутые слова звучали неразборчиво — послушай диктора и повтори.</div>
      )}
      {myRecording && (
        <div className="row center-row">
          <PlayRecording url={myRecording} />
          <SpeakButton text={phrase} className="secondary" label="Диктор" />
        </div>
      )}
    </div>
  );
}

export function RepeatAloud({ text }: { text: string }) {
  const recorder = useRecorder(20000);
  const [check, setCheck] = useState<SpeechCheck | null>(null);
  const [myRec, setMyRec] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!recordingSupported()) return null;

  const go = async () => {
    if (recorder.recording) {
      haptic("light");
      return recorder.stop();
    }
    haptic("light");
    const blob = await recorder.start();
    if (!blob) return;
    setBusy(true);
    setError("");
    setMyRec(URL.createObjectURL(blob));
    try {
      const r = await api.checkSpeech(blob, { text });
      setCheck(r);
      haptic(r.score >= 95 ? "success" : r.score >= 70 ? "light" : "error");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="repeat-aloud">
      <MicButton
        recorder={recorder}
        busy={busy}
        onClick={go}
        className="secondary small"
        label={check ? "🎙 Ещё раз" : "🎙 Повтори вслух"}
      />
      {(error || recorder.error) && <div className="error small">{error || recorder.error}</div>}
      {check && <SpeechResult check={check} phrase={text} myRecording={myRec} />}
    </div>
  );
}

type RecorderView = { recording: boolean; starting: boolean; seconds: number; level: number };

export function LevelBars({ level }: { level: number }) {
  const bars = [0.35, 0.7, 1, 0.7, 0.35];
  return (
    <span className="level-bars" aria-hidden="true">
      {bars.map((k, i) => (
        <i key={i} style={{ transform: `scaleY(${Math.max(0.15, Math.min(1, level * k * 1.6))})` }} />
      ))}
    </span>
  );
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function MicButton({
  recorder,
  onClick,
  label,
  className = "secondary",
  busy = false,
  busyLabel = "⏳ Проверяю…",
  compact = false,
  disabled = false,
}: {
  recorder: RecorderView;
  onClick: () => void;
  label: string;
  className?: string;
  busy?: boolean;
  busyLabel?: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const state = busy ? "busy" : recorder.starting ? "starting" : recorder.recording ? "recording" : "idle";
  return (
    <button
      className={`${className} mic ${state}`}
      disabled={disabled || busy || recorder.starting}
      aria-pressed={recorder.recording}
      onClick={onClick}
    >
      {state === "busy" && (compact ? "⏳" : busyLabel)}
      {state === "starting" && (compact ? "⏳" : "⏳ Включаю микрофон…")}
      {state === "recording" &&
        (compact ? (
          <>
            ⏹
          </>
        ) : (
          <>
            <span className="rec-dot" />
            <LevelBars level={recorder.level} />
            <span>Готово · {clock(recorder.seconds)}</span>
          </>
        ))}
      {state === "idle" && label}
    </button>
  );
}

export function RecordingStrip({ recorder, hint }: { recorder: RecorderView; hint: string }) {
  if (!recorder.recording && !recorder.starting) return null;
  return (
    <div className="recording-strip" role="status">
      {recorder.starting ? (
        <span>⏳ Включаю микрофон…</span>
      ) : (
        <>
          <span className="rec-dot" />
          <b>{clock(recorder.seconds)}</b>
          <LevelBars level={recorder.level} />
          <span className="muted">{recorder.level < 0.05 ? "Не слышу, говори громче или ближе" : hint}</span>
        </>
      )}
    </div>
  );
}

export function PlayRecording({ url, label = "Моя запись" }: { url: string; label?: string }) {
  const st = useAudioState();
  const phase = st?.key === recordingKey(url) ? st.phase : null;
  return (
    <button
      className={`secondary speak-btn ${phase ?? ""}`}
      aria-pressed={phase === "playing"}
      onClick={(e) => {
        e.stopPropagation();
        haptic("light");
        playUrl(url);
      }}
    >
      {phase === "loading" ? "⏳" : phase === "playing" ? "⏸" : "▶️"} {label}
    </button>
  );
}

export function SpeakButton({
  text,
  slow = false,
  voice = "us",
  label,
  className = "icon",
}: {
  text: string;
  slow?: boolean;
  voice?: string;
  label?: string;
  className?: string;
}) {
  const st = useAudioState();
  const phase = st?.key === audioKey(text, slow, voice) ? st.phase : null;
  return (
    <button
      className={`${className} speak-btn ${phase ?? ""}`}
      aria-busy={phase === "loading"}
      aria-pressed={phase === "playing"}
      aria-label={slow ? "послушать медленно" : "послушать"}
      title={phase === "playing" ? "остановить" : slow ? "медленно" : "послушать"}
      onClick={(e) => {
        e.stopPropagation();
        haptic("light");
        toggleSpeak(text, slow, voice);
      }}
    >
      {phase === "loading" ? "⏳" : phase === "playing" ? "⏸" : slow ? "🐢" : "🔊"}
      {label ? ` ${label}` : ""}
    </button>
  );
}

export function SpeakIcon({ text, slow = false, voice = "us" }: { text: string; slow?: boolean; voice?: string }) {
  const st = useAudioState();
  const phase = st?.key === audioKey(text, slow, voice) ? st.phase : null;
  return (
    <span className={`speaker speak-btn ${phase ?? ""}`}>{phase === "loading" ? " ⏳" : phase === "playing" ? " ⏸" : " 🔊"}</span>
  );
}

export function usePlaying(text: string, slow = false, voice = "us"): boolean {
  const st = useAudioState();
  return st?.key === audioKey(text, slow, voice) && st.phase === "playing";
}
