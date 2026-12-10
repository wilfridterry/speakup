"""Speech recognition (local faster-whisper) and comparison with the expected phrase.

The expected phrase is deliberately NOT given to Whisper as a prompt: that would bias recognition
toward the right answer and hide real mistakes.
"""

import asyncio
import difflib
import io
import logging
import re
import threading
from dataclasses import dataclass

from .config import settings

log = logging.getLogger(__name__)

_model = None
_lock = asyncio.Lock()  # one transcription at a time: keeps RAM/CPU predictable on a small VPS
_load_lock = threading.Lock()  # warmup and a first request must not load two models at once


def _load():
    global _model
    with _load_lock:
        return _load_locked()


def _load_locked():
    global _model
    if _model is None:
        from faster_whisper import WhisperModel

        log.info("loading whisper model %s", settings.whisper_model)
        _model = WhisperModel(
            settings.whisper_model,
            device="cpu",
            compute_type="int8",
            download_root=str(settings.data_dir / "whisper"),
        )
    return _model


async def warmup():
    try:
        await asyncio.to_thread(_load)
    except Exception:
        log.exception("whisper model failed to load")


MAX_SECONDS = 65


class TooLong(Exception):
    pass


@dataclass
class Word:
    text: str
    probability: float
    start: float = 0.0
    end: float = 0.0


def _transcribe_sync(audio: bytes) -> list[Word]:
    model = _load()
    segments, info = model.transcribe(
        io.BytesIO(audio),
        language="en",
        beam_size=5,
        word_timestamps=True,
        vad_filter=True,
        condition_on_previous_text=False,
    )
    if info.duration > MAX_SECONDS:  # segments are lazy: nothing has been decoded by Whisper yet
        raise TooLong()
    words = []
    for seg in segments:
        for w in seg.words or []:
            words.append(Word(w.word.strip(), w.probability, w.start, w.end))
    return words


async def transcribe(audio: bytes) -> list[Word]:
    async with _lock:
        return await asyncio.to_thread(_transcribe_sync, audio)


# ---------- comparison ----------

CONTRACTIONS = {
    "i'm": "i am", "you're": "you are", "we're": "we are", "they're": "they are",
    "he's": "he is", "she's": "she is", "it's": "it is", "that's": "that is",
    "what's": "what is", "there's": "there is", "here's": "here is", "who's": "who is",
    "let's": "let us", "i've": "i have", "you've": "you have", "we've": "we have",
    "they've": "they have", "i'll": "i will", "you'll": "you will", "we'll": "we will",
    "they'll": "they will", "it'll": "it will", "i'd": "i would", "you'd": "you would",
    "we'd": "we would", "they'd": "they would", "don't": "do not", "doesn't": "does not",
    "didn't": "did not", "can't": "can not", "cannot": "can not", "won't": "will not",
    "wouldn't": "would not", "shouldn't": "should not", "couldn't": "could not",
    "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not",
    "haven't": "have not", "hasn't": "has not", "hadn't": "had not", "gonna": "going to",
    "wanna": "want to", "gotta": "got to", "ok": "okay",
}
# Placeholders in dictionary-style phrases ("walk sb through sth") match anything
PLACEHOLDERS = {"sb", "sth", "smb", "smth", "someone's", "sb's", "sth's", "...", "…"}


def normalize_word(word: str) -> list[str]:
    w = word.lower().replace("’", "'").replace("‘", "'")
    w = re.sub(r"[^a-z0-9' ]", " ", w).strip(" '")
    out = []
    for part in w.split():
        part = part.strip("'")
        if not part:
            continue
        out.extend(CONTRACTIONS.get(part, part).split())
    return out


@dataclass
class CheckResult:
    transcript: str
    score: int  # 0..100
    words: list[dict]  # expected words with status: ok | unclear | wrong | missing
    extra: list[str]  # words said that aren't in the phrase
    suggested_rating: int

    def as_dict(self) -> dict:
        return self.__dict__


UNCLEAR_PROB = 0.5


def compare(expected: str, heard: list[Word]) -> CheckResult:
    # expected tokens, remembering which display word each came from
    display = [w for w in re.split(r"\s+", expected.strip()) if w]
    exp_tokens: list[str] = []
    exp_owner: list[int] = []
    placeholders: set[int] = set()
    for i, w in enumerate(display):
        if w.lower().strip(".,!?") in PLACEHOLDERS or w.lower().startswith(("sb/", "sth/")):
            placeholders.add(i)
            continue
        for t in normalize_word(w):
            exp_tokens.append(t)
            exp_owner.append(i)

    got_tokens: list[str] = []
    got_prob: list[float] = []
    for w in heard:
        for t in normalize_word(w.text):
            got_tokens.append(t)
            got_prob.append(w.probability)

    status = ["missing"] * len(exp_tokens)
    heard_as: dict[int, str] = {}
    extra: list[str] = []
    sm = difflib.SequenceMatcher(None, exp_tokens, got_tokens, autojunk=False)
    for op, a1, a2, b1, b2 in sm.get_opcodes():
        if op == "equal":
            for k in range(a2 - a1):
                status[a1 + k] = "unclear" if got_prob[b1 + k] < UNCLEAR_PROB else "ok"
        elif op == "replace":
            for k in range(a2 - a1):
                status[a1 + k] = "wrong"
            heard_as[a1] = " ".join(got_tokens[b1:b2])
        elif op == "insert":
            extra.extend(got_tokens[b1:b2])

    # fold token statuses back onto display words (worst status wins)
    rank = {"ok": 0, "unclear": 1, "wrong": 2, "missing": 3}
    word_status: dict[int, str] = {}
    word_heard: dict[int, str] = {}
    for t, owner in enumerate(exp_owner):
        cur = word_status.get(owner, "ok")
        if rank[status[t]] >= rank[cur]:
            word_status[owner] = status[t]
        if t in heard_as:
            word_heard[owner] = heard_as[t]
    words = [
        {"text": w, "status": "any" if i in placeholders else word_status.get(i, "ok"), "heard": word_heard.get(i)}
        for i, w in enumerate(display)
    ]

    total = len(exp_tokens) or 1
    good = sum(1 for s in status if s == "ok") + 0.5 * sum(1 for s in status if s == "unclear")
    # a few extra words are fine (fillers, words filling "sb/sth"); many extra words lower the score a bit
    allowance = 2 + 3 * len(placeholders)
    penalty = max(len(extra) - allowance, 0) * 0.5
    score = max(0, round(100 * (good - penalty) / total))

    if score >= 95:
        rating = 3
    elif score >= 70:
        rating = 2
    else:
        rating = 1
    return CheckResult(
        transcript=" ".join(w.text for w in heard).strip(),
        score=score,
        words=words,
        extra=extra,
        suggested_rating=rating,
    )


# ---------- fluency (monologues) ----------

LONG_PAUSE = 0.6  # seconds between words; Whisper timestamps are too coarse for the 0.25 s used in labs


def _contains(tokens: list[str], phrase: str) -> bool:
    """Is `phrase` said in `tokens`? Placeholders (sb/sth) split it into parts that must appear in order."""
    parts, cur = [], []
    for w in phrase.split():
        if w.lower() in PLACEHOLDERS:
            if cur:
                parts.append(cur)
            cur = []
        else:
            cur.extend(normalize_word(w))
    if cur:
        parts.append(cur)
    if not parts:
        return False
    i = 0
    for part in parts:
        n = len(part)
        while i + n <= len(tokens) and tokens[i : i + n] != part:
            i += 1
        if i + n > len(tokens):
            return False
        i += n
    return True


def fluency(words: list[Word], phrases: list[str]) -> dict:
    """Speech rate, pauses and mean length of run — the standard measures of speaking fluency."""
    timed = [w for w in words if w.text and w.end > w.start]
    tokens = [t for w in words for t in normalize_word(w.text)]
    if len(timed) < 2:
        return {
            "transcript": " ".join(w.text for w in words),
            "words": len(tokens),
            "speaking_seconds": 0,
            "wpm": 0,
            "long_pauses": 0,
            "mean_run": len(tokens),
            "used_phrases": [p for p in phrases if _contains(tokens, p)],
        }
    span = timed[-1].end - timed[0].start
    gaps = [b.start - a.end for a, b in zip(timed, timed[1:])]
    pauses = sum(1 for g in gaps if g >= LONG_PAUSE)
    return {
        "transcript": " ".join(w.text for w in words),
        "words": len(tokens),
        "speaking_seconds": round(span, 1),
        "wpm": round(len(tokens) / span * 60) if span > 0 else 0,
        "long_pauses": pauses,
        "mean_run": round(len(tokens) / (pauses + 1), 1),  # words between long pauses
        "used_phrases": [p for p in phrases if _contains(tokens, p)],
    }
