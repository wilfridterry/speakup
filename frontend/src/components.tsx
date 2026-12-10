import { useState } from "react";
import { api, type SpeechCheck } from "./api";
import { playUrl, speak } from "./audio";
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
          <button className="secondary" onClick={() => playUrl(myRecording)}>
            ▶️ Моя запись
          </button>
          <button className="secondary" onClick={() => speak(phrase)}>
            🔊 Диктор
          </button>
        </div>
      )}
    </div>
  );
}

/** "Say the corrected version aloud": record → compare with `text` → show the result. */
export function RepeatAloud({ text }: { text: string }) {
  const recorder = useRecorder(20000);
  const [check, setCheck] = useState<SpeechCheck | null>(null);
  const [myRec, setMyRec] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!recordingSupported()) return null;

  const go = async () => {
    if (recorder.recording) return recorder.stop();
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
      <button className={`link small ${recorder.recording ? "rec" : ""}`} disabled={busy} onClick={go}>
        {busy ? "⏳ проверяю…" : recorder.recording ? "⏹ готово" : check ? "🎙 ещё раз" : "🎙 повтори вслух"}
      </button>
      {(error || recorder.error) && <div className="error small">{error || recorder.error}</div>}
      {check && <SpeechResult check={check} phrase={text} myRecording={myRec} />}
    </div>
  );
}
