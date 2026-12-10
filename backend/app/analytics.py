"""Learning analytics.

What is measured follows how researchers measure language learning:
- Memory: real recall rate of cards that were due ("true retention"), compared with what FSRS predicted
  and with the target (90%). Plus how many phrases are in long-term memory and the review forecast.
- Speaking, by the CAF model (Complexity, Accuracy, Fluency) used in second-language research:
  complexity = words per message in conversation; accuracy = share of messages without mistakes,
  mistake types, self-corrections after a hint; fluency = words per minute and pauses in monologues.
- Listening: accuracy per sound contrast.
- Habit: active days and approximate minutes.

Insights are plain rules over these numbers (no AI calls, free and predictable).
"""

import html
import json
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

from sqlalchemy import select

from . import srs
from .config import settings
from .db import AsyncSession, Card, Event, ReviewLog, User, utcnow
from .services import local_date

LONG_TERM_DAYS = 21  # FSRS stability at which a phrase counts as "in long-term memory"

ERROR_LABELS = {
    "article": "Артикли (a / the)",
    "tense": "Времена",
    "preposition": "Предлоги",
    "word_order": "Порядок слов, вопросы",
    "word_choice": "Выбор слова, калька с русского",
    "verb_form": "Формы глагола (-s, неправильные)",
    "plural": "Число, исчисляемость",
    "other": "Другое",
}

ERROR_TIPS = {
    "article": "a — «какой-то, один из», the — «тот самый, понятно какой». Перед своими фразами "
    "спрашивай себя: собеседник знает, о чём речь?",
    "tense": "проверь, о прошлом ли речь (did, was) и есть ли связь с настоящим (have done). "
    "Сохраняй исправленные фразы в карточки целиком.",
    "preposition": "предлоги не переводятся с русского, их учат внутри фраз (interested in, depend on). "
    "Добавляй такие исправления в карточки.",
    "word_order": "порядок жёсткий: кто — что делает — что — где — когда. "
    "В вопросах вспомогательный глагол впереди: Do you…? Where did you…?",
    "word_choice": "это след дословного перевода. Сохраняй «как сказать естественнее» в карточки: "
    "так появляются готовые фразы вместо перевода.",
    "verb_form": "he/she/it + s (she works), неправильные глаголы (went, bought). "
    "Хорошо закрепляется монологом про чужой день.",
    "plural": "much — для неисчисляемых, many — для исчисляемых; advice, information, news — без -s.",
    "other": "посмотри разбор последних разговоров и повтори исправленные фразы вслух.",
}


def _dump(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False)


def log(session: AsyncSession, user_id: int, kind: str, **data) -> None:
    """Add an event to the session; the caller commits."""
    session.add(Event(user_id=user_id, kind=kind, data=_dump(data)))


async def log_now(session: AsyncSession, user_id: int, kind: str, **data) -> None:
    log(session, user_id, kind, **data)
    await session.commit()


def review_snapshot(card: Card) -> dict:
    """Card state BEFORE a review: was it a real (due, graduated) review, and what FSRS predicted."""
    fc = json.loads(card.fsrs_json)
    return {
        "dir": card.direction,
        "state": fc.get("state"),  # 1 learning, 2 review, 3 relearning
        "r": round(srs.retrievability(card) or 0, 3) if card.reps else None,
    }


# ---------- report ----------


def _week(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _rate(ok: int, n: int) -> float | None:
    return round(ok / n, 3) if n else None


async def report(session: AsyncSession, user: User, weeks: int = 8) -> dict:
    now = utcnow()
    today = local_date(user, now)
    since = now - timedelta(days=max(weeks * 7, 84) + 7)

    events = (
        await session.scalars(
            select(Event).where(Event.user_id == user.id, Event.created_at >= since).order_by(Event.created_at)
        )
    ).all()
    logs = (
        await session.execute(
            select(ReviewLog.reviewed_at, ReviewLog.duration_ms).where(
                ReviewLog.user_id == user.id, ReviewLog.reviewed_at >= since
            )
        )
    ).all()
    cards = (await session.scalars(select(Card).where(Card.user_id == user.id))).all()

    ev = defaultdict(list)
    for e in events:
        ev[e.kind].append((local_date(user, e.created_at), json.loads(e.data or "{}"), e.created_at))

    memory = _memory(cards, ev["review"], now, today)
    week_list = [_week(today) - timedelta(weeks=i) for i in range(weeks - 1, -1, -1)]
    weekly = _weekly(week_list, ev, logs, user)
    errors = _errors(ev["chat_turn"], today)
    fluency = _fluency(ev["monologue"])
    sounds = _sounds(ev["sounds"])
    activity = _activity(ev, logs, user, today)
    out = {
        "memory": memory,
        "weekly": weekly,
        "errors": errors,
        "fluency": fluency,
        "sounds": sounds,
        "activity": activity,
    }
    out["insights"] = insights(out)
    return out


def _memory(cards: list[Card], reviews: list, now: datetime, today: date) -> dict:
    by_dir = {"recog": [], "prod": []}
    for c in cards:
        by_dir.setdefault(c.direction, []).append(c)

    def stab(c: Card) -> float:
        return json.loads(c.fsrs_json).get("stability") or 0

    prod = by_dir["prod"]
    long_term = sum(1 for c in prod if c.reps and stab(c) >= LONG_TERM_DAYS)
    seen = sum(1 for c in by_dir["recog"] if c.reps)
    # expected number of phrases you'd recall right now = sum of recall probabilities
    recall_now = {d: round(sum(srs.retrievability(c, now) or 0 for c in cs)) for d, cs in by_dir.items()}

    # true retention: only due reviews of graduated cards (state 2), last 30 days
    month_ago = today - timedelta(days=30)
    retention = {}
    for d in ("recog", "prod"):
        rs = [x for day, x, _ in reviews if day >= month_ago and x.get("dir") == d and x.get("state") == 2]
        ok = sum(1 for x in rs if x.get("rating", 1) > 1)
        preds = [x["r"] for x in rs if x.get("r") is not None]
        retention[d] = {
            "actual": _rate(ok, len(rs)),
            "predicted": round(sum(preds) / len(preds), 3) if preds else None,
            "n": len(rs),
        }

    forecast = [0] * 14
    for c in cards:
        if c.reps:
            days = (c.due - now).total_seconds() / 86400
            idx = max(int(days), 0)
            if idx < 14:
                forecast[idx] += 1
    return {
        "phrases": len(prod),
        "seen": seen,
        "long_term": long_term,
        "recall_now": recall_now,
        "retention": retention,
        "target": settings.desired_retention,
        "forecast": forecast,
    }


def _weekly(weeks: list[date], ev: dict, logs: list, user: User) -> list[dict]:
    rows = {w: defaultdict(float) for w in weeks}
    lists = {w: defaultdict(list) for w in weeks}

    def bucket(day: date):
        w = _week(day)
        return (rows[w], lists[w]) if w in rows else (None, None)

    for day, x, _ in ev["review"]:
        r, l = bucket(day)
        if r is None:
            continue
        r["reviews"] += 1
        if x.get("state") == 2 and x.get("dir") == "prod":
            l["prod_ok"].append(1 if x.get("rating", 1) > 1 else 0)
    for at, ms in logs:
        r, _ = bucket(local_date(user, at))
        if r is not None:
            r["minutes"] += min(ms or 8000, 60000) / 60000
    for day, x, _ in ev["speech"]:
        r, l = bucket(day)
        if r is not None:
            l["speech"].append(x.get("score", 0))
    for day, x, _ in ev["chat_turn"]:
        r, l = bucket(day)
        if r is None:
            continue
        r["chat_turns"] += 1
        r["minutes"] += 0.75
        l["words"].append(x.get("words", 0))
        l["clean"].append(0 if x.get("corrections") else 1)
        l["used"].append(x.get("used", 0))
        if x.get("retry"):
            l["self_fix"].append(0 if x.get("corrections") else 1)
    for day, x, _ in ev["chat_session"]:
        r, _ = bucket(day)
        if r is not None and x.get("goal"):
            r["goals"] += 1
    for day, x, _ in ev["monologue"]:
        r, l = bucket(day)
        if r is None:
            continue
        r["minutes"] += (x.get("seconds") or 0) / 60
        l["wpm"].append(x.get("wpm", 0))
    for day, x, _ in ev["sounds"]:
        r, _ = bucket(day)
        if r is not None:
            r["minutes"] += sum(v[1] for v in (x.get("results") or {}).values()) * 6 / 60

    def avg(xs):
        return round(sum(xs) / len(xs), 2) if xs else None

    out = []
    for w in weeks:
        r, l = rows[w], lists[w]
        out.append({
            "week": w.isoformat(),
            "reviews": int(r["reviews"]),
            "minutes": round(r["minutes"]),
            "prod_retention": avg(l["prod_ok"]),
            "speech_score": avg(l["speech"]),
            "chat_turns": int(r["chat_turns"]),
            "words_per_turn": avg(l["words"]),
            "error_free": avg(l["clean"]),
            "self_fix": avg(l["self_fix"]),
            "phrases_per_turn": avg(l["used"]),
            "goals": int(r["goals"]),
            "best_wpm": max(l["wpm"]) if l["wpm"] else None,
        })
    return out


def _errors(turns: list, today: date) -> dict:
    recent, before = Counter(), Counter()
    for day, x, _ in turns:
        age = (today - day).days
        target = recent if age < 30 else before if age < 60 else None
        if target is not None:
            for cat in x.get("cats", []):
                target[cat] += 1
    total = sum(recent.values())
    return {
        "total": total,
        "turns": sum(1 for day, _, _ in turns if (today - day).days < 30),
        "categories": [
            {"category": c, "label": ERROR_LABELS.get(c, c), "count": n, "before": before.get(c, 0)}
            for c, n in recent.most_common()
        ],
    }


def _fluency(rounds: list) -> list[dict]:
    """Monologue sessions: rounds grouped by the client's session id."""
    sessions: dict[str, dict] = {}
    for day, x, _ in rounds:
        sid = str(x.get("session") or day)
        s = sessions.setdefault(sid, {"date": day.isoformat(), "topic": x.get("topic", ""), "rounds": {}})
        s["rounds"][int(x.get("round", 0))] = {
            "wpm": x.get("wpm", 0),
            "pauses_pm": round(x.get("long_pauses", 0) / x["speaking_seconds"] * 60, 1)
            if x.get("speaking_seconds")
            else None,
        }
    out = []
    for s in sessions.values():
        rs = [s["rounds"][k] for k in sorted(s["rounds"])]
        out.append({"date": s["date"], "topic": s["topic"], "wpm": [r["wpm"] for r in rs],
                    "pauses_pm": [r["pauses_pm"] for r in rs]})
    return out[-20:]


def _sounds(sessions: list) -> list[dict]:
    per: dict[str, list[tuple[int, int]]] = defaultdict(list)
    for _, x, _ in sessions:
        for contrast, (right, total) in (x.get("results") or {}).items():
            per[contrast].append((right, total))
    out = []
    for contrast, rs in per.items():
        total = sum(t for _, t in rs)
        half = len(rs) // 2
        first = rs[: max(half, 1)]
        last = rs[half:] if len(rs) > 1 else []
        out.append({
            "contrast": contrast,
            "total": total,
            "accuracy": _rate(sum(r for r, _ in rs), total),
            "first": _rate(sum(r for r, _ in first), sum(t for _, t in first)),
            "last": _rate(sum(r for r, _ in last), sum(t for _, t in last)) if last else None,
        })
    return sorted(out, key=lambda s: s["accuracy"] or 0)


def _activity(ev: dict, logs: list, user: User, today: date, days: int = 84) -> list[dict]:
    count: Counter = Counter()
    for at, _ in logs:
        count[local_date(user, at)] += 1
    for kind in ("chat_turn", "monologue", "speech"):
        for day, _, _ in ev[kind]:
            count[day] += 1
    start = today - timedelta(days=days - 1)
    return [{"date": (start + timedelta(days=i)).isoformat(), "n": count.get(start + timedelta(days=i), 0)}
            for i in range(days)]


# ---------- insights ----------


def _pct(x: float) -> str:
    return f"{round(x * 100)}%"


def insights(rep: dict) -> list[dict]:
    """A few plain-language conclusions, most useful first. Each has a kind: good / warn / tip."""
    out: list[dict] = []
    mem, weeks, errors = rep["memory"], rep["weekly"], rep["errors"]
    this, last = weeks[-1], weeks[-2] if len(weeks) > 1 else None
    recog, prod = mem["retention"]["recog"], mem["retention"]["prod"]
    target = mem["target"]

    # memory calibration
    for name, r in (("Речь (RU→EN)", prod), ("Понимание (EN→RU)", recog)):
        if r["n"] >= 30 and r["actual"] is not None and r["actual"] < target - 0.08:
            out.append({"kind": "warn", "text": f"{name}: вспоминаешь {_pct(r['actual'])} при цели {_pct(target)}. "
                        "Повторений слишком много забывается — уменьши новые фразы в день или отвечай "
                        "«Не вспомнил» честнее, тогда алгоритм подстроится."})
            break
    if recog["n"] >= 50 and prod["n"] >= 50 and (recog["actual"] or 0) > 0.95 and (prod["actual"] or 0) > 0.94:
        out.append({"kind": "good", "text": f"Помнишь лучше плана ({_pct(prod['actual'])} речь, {_pct(recog['actual'])} понимание). "
                    "Можно добавить новых фраз в день."})
    if prod["n"] >= 20 and recog["n"] >= 20 and prod["actual"] is not None and recog["actual"] is not None:
        gap = recog["actual"] - prod["actual"]
        if gap >= 0.1:
            out.append({"kind": "tip", "text": f"Понимаешь фразы заметно лучше, чем произносишь сам "
                        f"({_pct(recog['actual'])} против {_pct(prod['actual'])}). Это нормально, но лечится "
                        "только говорением: отвечай на карточки вслух и проходи ролевые задания."})

    # conversation (CAF)
    act = [w for w in weeks if w["chat_turns"] >= 5]
    if len(act) >= 2:
        a, b = act[0], act[-1]
        if a["error_free"] is not None and b["error_free"] is not None and b["error_free"] - a["error_free"] >= 0.1:
            out.append({"kind": "good", "text": f"Реплик без ошибок стало больше: {_pct(a['error_free'])} → {_pct(b['error_free'])}."})
        if a["words_per_turn"] and b["words_per_turn"] and b["words_per_turn"] >= a["words_per_turn"] * 1.2:
            out.append({"kind": "good", "text": f"Реплики стали длиннее: {a['words_per_turn']:.0f} → {b['words_per_turn']:.0f} слов. "
                        "Значит, строишь фразы сложнее."})
    if this["reviews"] > 0 and this["chat_turns"] == 0 and (last is None or last["chat_turns"] == 0):
        out.append({"kind": "tip", "text": "Две недели без разговорной практики. Карточки дают знание фраз, "
                    "а говорить учит диалог: попробуй одно ролевое задание сегодня."})
    if errors["categories"] and errors["total"] >= 4:
        top = errors["categories"][0]
        share = top["count"] / errors["total"]
        if share >= 0.25:
            out.append({"kind": "tip", "text": f"Чаще всего ошибки — {top['label'].lower()} "
                        f"({top['count']} из {errors['total']} за месяц): {ERROR_TIPS.get(top['category'], '')}"})
    fixes = [w["self_fix"] for w in weeks[-4:] if w["self_fix"] is not None]
    if fixes and sum(fixes) / len(fixes) >= 0.6:
        out.append({"kind": "good", "text": f"После подсказки исправляешь сам в {_pct(sum(fixes) / len(fixes))} случаев — "
                    "это самый полезный вид исправления."})

    # fluency
    fl = [s for s in rep["fluency"] if len(s["wpm"]) >= 3]
    if len(fl) >= 2 and fl[0]["wpm"][0] and fl[-1]["wpm"][0] >= fl[0]["wpm"][0] * 1.15:
        out.append({"kind": "good", "text": f"Темп первого круга монолога вырос: {fl[0]['wpm'][0]} → {fl[-1]['wpm'][0]} слов/мин. "
                    "То есть ты говоришь быстрее уже без разгона."})

    # listening
    weak = [s for s in rep["sounds"] if s["total"] >= 10 and (s["accuracy"] or 0) < 0.8]
    if weak:
        out.append({"kind": "tip", "text": f"На слух хуже всего различаешь «{weak[0]['contrast']}» ({_pct(weak[0]['accuracy'])}). "
                    "Потренируй именно эту пару в «Трудных звуках»."})

    # load
    peak = max(mem["forecast"][1:8] or [0])
    if peak >= 150:
        out.append({"kind": "warn", "text": f"На этой неделе в один из дней накопится {peak} повторений. "
                    "Чтобы не утонуть, на пару дней поставь меньше новых фраз."})

    if not out:
        has_data = any(w["reviews"] or w["chat_turns"] for w in weeks)
        out.append({"kind": "tip", "text": "Пока мало данных для выводов: через неделю занятий здесь появятся "
                    "тренды по памяти, точности и беглости." if not has_data else
                    "Всё идёт ровно. Продолжай: карточки вслух + одно ролевое задание в день."})
    # problems first, but always keep the good news in view
    order = {"warn": 0, "tip": 1, "good": 2}
    problems = sorted((i for i in out if i["kind"] != "good"), key=lambda i: order[i["kind"]])[:3]
    good = [i for i in out if i["kind"] == "good"][:2]
    return problems + good


def weekly_report_text(rep: dict) -> str:
    """Sunday message in the bot: this week vs last week, plus the top insights."""
    w, p = rep["weekly"][-1], rep["weekly"][-2]
    mem = rep["memory"]

    def delta(a, b, fmt=lambda v: str(v)):
        if a is None:
            return "—"
        if b is None or a == b:
            return fmt(a)
        return f"{fmt(a)} ({'↑' if a > b else '↓'} с {fmt(b)})"

    lines = [
        "📈 <b>Итоги недели</b>",
        f"⏱ Время: ~{delta(w['minutes'], p['minutes'])} мин",
        f"🃏 Повторений: {delta(w['reviews'], p['reviews'])}",
        f"🧠 В долгой памяти: {mem['long_term']} из {mem['phrases']} фраз",
    ]
    if w["chat_turns"]:
        lines.append(f"💬 Реплик в диалогах: {delta(w['chat_turns'], p['chat_turns'])}")
        lines.append(f"✅ Без ошибок: {delta(w['error_free'], p['error_free'], _pct)}")
    if w["best_wpm"]:
        lines.append(f"⚡ Лучший темп монолога: {delta(w['best_wpm'], p['best_wpm'])} слов/мин")
    tips = [i["text"] for i in rep["insights"]][:2]
    if tips:
        lines.append("")
        lines.extend(f"• {html.escape(t)}" for t in tips)
    return "\n".join(lines)
