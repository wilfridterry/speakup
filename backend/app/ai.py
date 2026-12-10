"""Claude: card generation and the conversation tutor."""

import logging
from typing import Literal

import anthropic
from pydantic import BaseModel, Field, ValidationError

from .config import settings

log = logging.getLogger(__name__)
client = anthropic.AsyncAnthropic()

# Server-side refusal fallback (beta): if the model declines, the API retries on a fallback model.
# Only some models support it (not Haiku), so it's added per model.
FALLBACK_MODELS = ("claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-")


def _model_kwargs(model: str) -> dict:
    if model.startswith(FALLBACK_MODELS):
        return {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
    return {}


class AIError(Exception):
    pass


def _status_message(code: int) -> str:
    if code in (401, 403):
        return "ИИ недоступен: неверный ANTHROPIC_API_KEY в .env"
    if code == 429:
        return "ИИ перегружен или исчерпан лимит, попробуй через минуту"
    if code == 400:
        return "ИИ не принял запрос, попробуй ещё раз"
    if code >= 500:
        return "сервис ИИ временно недоступен, попробуй через минуту"
    return f"ошибка ИИ ({code}), попробуй ещё раз"


class GeneratedNote(BaseModel):
    en: str = Field(description="English phrase/chunk as a native speaker would say it")
    ru: str = Field(description="Natural Russian translation")
    example_en: str = Field(description="Short realistic example sentence using the phrase")
    example_ru: str = Field(description="Russian translation of the example")
    tip: str = Field(description="One short usage note in Russian (register, nuance, common mistake). May be empty.")


LIMITS = {"en": 300, "ru": 300, "example_en": 400, "example_ru": 500, "tip": 300}


def clean_note(n: GeneratedNote) -> GeneratedNote | None:
    """Trim and clip what the model returned so it always fits the API limits; drop empty cards."""
    data = {k: " ".join(str(getattr(n, k) or "").split())[:cap] for k, cap in LIMITS.items()}
    if not data["en"] or not data["ru"]:
        return None
    return GeneratedNote(**data)


class GeneratedDeck(BaseModel):
    title: str = Field(description="Short deck title in Russian, with one fitting emoji at the start")
    notes: list[GeneratedNote]


CARD_PRINCIPLES = """\
You create flashcards for a Russian-speaking adult whose goal is to SPEAK English fluently.
Principles:
- Teach chunks, not isolated words: collocations, sentence frames, fixed expressions, \
phrasal verbs, and whole high-frequency utterances people actually say in that situation \
("I'm running a bit late", "Could you walk me through...", "It depends on...").
- Prefer what is most useful for speaking first (highest frequency in real conversation).
- Spoken, natural, modern English (American by default). No textbook or archaic phrasing.
- Each phrase is short enough to say in one breath (2–10 words). Use "sb/sth" placeholders only when unavoidable.
- The Russian translation must be natural Russian, not a word-for-word calque, so the learner \
can produce the English from it.
- Example sentences: short, realistic, everyday, with the phrase used exactly.
- tip: in Russian, max ~15 words — only if there's a real trap (false friend, preposition, register).
- Match the learner's CEFR level: slightly above it (i+1), never far beyond."""


async def _parse(
    system: str,
    messages: list,
    output_format,
    model: str,
    max_tokens: int = 16000,
    cache: bool = False,
    effort: str | None = None,
):
    extra = _model_kwargs(model)
    if effort:
        extra["output_config"] = {"effort": effort}
    if cache:
        # Caches the system prompt + conversation so far; the next turn re-reads it at 0.1x price.
        extra["cache_control"] = {"type": "ephemeral"}
    try:
        resp = await client.beta.messages.parse(
            model=model,
            max_tokens=max_tokens,
            system=system,
            messages=messages,
            output_format=output_format,
            **extra,
        )
    except anthropic.APIStatusError as e:
        log.exception("Claude API error")
        raise AIError(_status_message(e.status_code)) from e
    except anthropic.APIConnectionError as e:
        raise AIError("Claude API unreachable") from e
    except ValidationError as e:
        # The SDK validates the JSON before we can look at stop_reason: a cut-off or a refusal lands here
        log.warning("Claude answer did not match the schema: %s", e)
        raise AIError("ответ ИИ оборвался или пришёл в неверном виде — попробуй ещё раз или меньше фраз") from e
    except (anthropic.AnthropicError, TypeError) as e:  # e.g. no API key configured
        log.exception("Claude client error")
        raise AIError("ИИ недоступен, проверь ANTHROPIC_API_KEY") from e
    u = resp.usage
    log.info(
        "claude %s: in=%s cache_read=%s cache_write=%s out=%s",
        model, u.input_tokens, u.cache_read_input_tokens, u.cache_creation_input_tokens, u.output_tokens,
    )
    if resp.stop_reason == "refusal":
        raise AIError("Claude declined the request")
    if resp.stop_reason == "max_tokens" or resp.parsed_output is None:
        raise AIError("response was cut off, try fewer cards")
    return resp.parsed_output


async def generate_deck(topic: str, level: str, count: int, avoid: list[str] | None = None) -> GeneratedDeck:
    avoid_txt = ""
    if avoid:
        avoid_txt = (
            "\nThe learner already knows these phrases (from all their decks) — do NOT repeat them "
            "or near-duplicates of them; find other useful phrases for this topic:\n"
        )
        avoid_txt += "\n".join(f"- {p}" for p in dict.fromkeys(avoid).keys() if p)[:20000]
    prompt = (
        f"Topic / situation: {topic}\n"
        f"Learner level: {level}\n"
        f"Make exactly {count} cards, ordered from most to least useful for speaking about this topic."
        f"{avoid_txt}"
    )
    deck = await _parse(
        CARD_PRINCIPLES,
        [{"role": "user", "content": prompt}],
        GeneratedDeck,
        settings.claude_model_cards,
        # ~30 cards + thinking; stays under the SDK's non-streaming limit (~21k)
        max_tokens=20000,
        effort=settings.claude_effort_cards,
    )
    deck.title = " ".join(deck.title.split())[:200] or topic[:200]
    deck.notes = [c for c in map(clean_note, deck.notes) if c]
    if not deck.notes:
        raise AIError("ИИ не вернул ни одной карточки, попробуй переформулировать тему")
    return deck


class SingleCard(BaseModel):
    note: GeneratedNote


async def card_from_text(text: str, level: str) -> GeneratedNote:
    """Sentence mining: turn any word/phrase/sentence the user sends into one good card."""
    prompt = (
        f"Learner level: {level}\n"
        "The learner saved this (it may be English or Russian, a word, phrase or sentence). "
        "Make ONE card for the most useful spoken chunk in it. If it's a single word, build the card "
        "around its most common collocation. If it's Russian, find the natural English way to say it.\n\n"
        f"<saved>{text}</saved>"
    )
    result = await _parse(
        CARD_PRINCIPLES, [{"role": "user", "content": prompt}], SingleCard, settings.claude_model_cards, 4000,
        effort=settings.claude_effort_cards,
    )
    note = clean_note(result.note)
    if note is None:
        raise AIError("ИИ вернул пустую карточку")
    return note


# ---------- Conversation tutor ----------


ErrorCategory = Literal[
    "article", "tense", "preposition", "word_order", "word_choice", "verb_form", "plural", "other"
]


class Correction(BaseModel):
    original: str = Field(description="What the learner wrote (the faulty fragment)")
    corrected: str = Field(description="Natural corrected version")
    explanation_ru: str = Field(description="Very short explanation in Russian")
    category: ErrorCategory = Field(
        description="Type of mistake: article (a/the/none), tense, preposition, word_order (incl. questions), "
        "word_choice (wrong or unnatural word, calque from Russian), verb_form (3rd person -s, irregular "
        "forms, gerund/infinitive), plural (number, countability), other"
    )


class TutorTurn(BaseModel):
    hint_ru: str = Field(
        description="Only when the rules allow a hint: a short nudge in Russian saying WHERE / WHAT KIND of "
        "mistake it is (e.g. «проверь время глагола в первой половине»), WITHOUT the correct answer. "
        "Otherwise empty."
    )
    corrections: list[Correction] = Field(
        description="Corrections of the learner's LAST message only, most important first, "
        "no more than the rules allow. Empty if it was fine."
    )
    better_way: str = Field(
        description="A more natural way a native speaker would phrase the learner's last message, "
        "or empty if it was already natural."
    )
    reply: str = Field(description="Your next line in the conversation, in English")
    used_target_phrases: list[str] = Field(
        description="Target phrases the learner used correctly in their last message"
    )
    goal_done: bool = Field(
        description="True if the learner has achieved the scenario goal by now (false in free conversation)"
    )


class Scenario(BaseModel):
    title_ru: str = Field(description="Short title in Russian with one emoji, e.g. «☕ Заказ в кофейне»")
    situation_ru: str = Field(description="1–2 sentences in Russian: where we are and who is who")
    goal_ru: str = Field(description="What the learner must achieve, concrete and checkable, in Russian")
    ai_role: str = Field(description="Who you (the AI) play, in English, e.g. 'a barista at a busy cafe'")
    target_phrases: list[str] = Field(description="3–5 phrases copied EXACTLY from the candidate list")
    opening_line: str = Field(description="Your first line in character, in English, 1–2 sentences")


STRICTNESS = {
    "gentle": "Correct at most ONE thing per message, and only if it blocks understanding or misuses a "
    "target phrase. Never give hint_ru (leave it empty).",
    "normal": "Correct at most TWO things per message. Priority: 1) mistakes that block understanding, "
    "2) misuse of target phrases, 3) mistakes the learner keeps repeating. Ignore small slips. "
    "If there's at least one correction, also give hint_ru.",
    "strict": "Correct up to THREE things per message, including unnatural word choice. "
    "If there's at least one correction, also give hint_ru.",
}

RETRY_NOTE = "(This is my second attempt after your hint: no hint now, give the corrections directly.)"

TUTOR_SYSTEM = """\
You are a friendly English conversation partner for a Russian-speaking learner (level {level}).
Goal: get them SPEAKING, and make them actively use the target phrases below.

{scenario}

Target phrases the learner is studying:
{phrases}

Rules:
- Stay in the scenario. Keep your reply short: 1–3 sentences, then ask a question or create a \
situation that naturally calls for one of the target phrases (rotate through them).
- Use simple, natural spoken English at their level.
- Corrections: {strictness} Don't nitpick punctuation or capitalization (they may be dictating by voice).
- A hint makes the learner fix the mistake themselves, which teaches more than seeing the answer. \
Point to the spot and the kind of mistake, never give away the corrected words in hint_ru.
- If they write in Russian, help them: put the English version in better_way and continue.
- If the scenario has a goal, steer the conversation towards it, and set goal_done once they reach it.
- The first turn (no learner message yet): open the scenario with a short question."""


def _scenario_text(topic: str, scenario: dict | None) -> str:
    if not scenario:
        return f"Scenario / topic: {topic}"
    return (
        f"Role-play: {scenario.get('situation_ru', '')}\n"
        f"You play: {scenario.get('ai_role', '')}. Stay in character.\n"
        f"The learner's goal: {scenario.get('goal_ru', '')}"
    )


async def tutor_turn(
    topic: str,
    level: str,
    phrases: list[str],
    history: list[dict],
    scenario: dict | None = None,
    strictness: str = "normal",
    retry: bool = False,
) -> TutorTurn:
    system = TUTOR_SYSTEM.format(
        level=level,
        scenario=_scenario_text(topic, scenario),
        phrases="\n".join(f"- {p}" for p in phrases[:60]) or "(none)",
        strictness=STRICTNESS.get(strictness, STRICTNESS["normal"]),
    )
    messages = [{"role": m["role"], "content": m["content"]} for m in history[-30:]]
    if not messages or messages[0]["role"] != "user":
        messages.insert(0, {"role": "user", "content": "(Start the conversation.)"})
    if retry and messages[-1]["role"] == "user":
        messages[-1] = {"role": "user", "content": f"{messages[-1]['content']}\n\n{RETRY_NOTE}"}
    turn = await _parse(system, messages, TutorTurn, settings.claude_model_chat, 4000, cache=True)
    if strictness == "gentle" or retry:
        turn.hint_ru = ""
    if not turn.corrections:
        turn.hint_ru = ""
    return turn


SCENARIO_SYSTEM = """\
You design short role-play speaking tasks for a Russian-speaking English learner.
A good task has a concrete goal with a clear end (agree on a price, reschedule a meeting, return \
a broken item, order for two people with an allergy) — not "chat about X". It should take 4–8 \
exchanges, fit the learner's level, and naturally require the chosen target phrases.
Pick 3–5 target phrases from the candidate list that fit ONE realistic situation, copy them exactly. \
If the list is empty, return an empty target_phrases list and build the task from the topic alone."""


async def make_scenario(topic: str, level: str, candidates: list[str], avoid_titles: list[str]) -> Scenario:
    avoid = ""
    if avoid_titles:
        avoid = "\nDon't repeat these recent tasks: " + "; ".join(avoid_titles[:10])
    prompt = (
        f"Topic: {topic}\nLearner level: {level}\n"
        "Candidate phrases (the learner is studying these):\n"
        + ("\n".join(f"- {p}" for p in candidates[:40]) or "(none)")
        + avoid
    )
    sc = await _parse(
        SCENARIO_SYSTEM, [{"role": "user", "content": prompt}], Scenario, settings.claude_model_chat, 3000
    )
    by_norm = {" ".join(c.lower().split()): c for c in candidates}
    picked = [by_norm[k] for k in (" ".join(p.lower().split()) for p in sc.target_phrases) if k in by_norm]
    sc.target_phrases = list(dict.fromkeys(picked))[:5] or candidates[:3]
    for k in ("title_ru", "situation_ru", "goal_ru", "ai_role", "opening_line"):
        setattr(sc, k, " ".join(getattr(sc, k).split())[:400])
    if not sc.opening_line:
        raise AIError("ИИ не смог придумать задание, попробуй ещё раз")
    return sc


class SessionSummary(BaseModel):
    goal_achieved: bool = Field(description="Did the learner achieve the role-play goal (false if there was none)")
    praise_ru: str = Field(description="One or two sentences in Russian: what went well, specific")
    used_phrases: list[str] = Field(description="Target phrases the learner used correctly")
    missed_phrases: list[str] = Field(description="Target phrases the learner never used")
    mistakes: list[Correction] = Field(
        description="Up to 5 most important mistakes of the session, recurring ones first"
    )
    phrases_to_learn: list[str] = Field(
        description="Up to 5 natural English chunks the learner needed or lacked in this conversation"
    )
    next_tip_ru: str = Field(description="One concrete thing in Russian to focus on next time")


SUMMARY_SYSTEM = """\
You review a finished English speaking session of a Russian-speaking learner (level {level}).
{scenario}
Target phrases: {phrases}
Look only at the learner's messages. Be honest and specific, encouraging but not flattering."""


async def session_summary(
    topic: str, level: str, phrases: list[str], history: list[dict], scenario: dict | None
) -> SessionSummary:
    system = SUMMARY_SYSTEM.format(
        level=level, scenario=_scenario_text(topic, scenario), phrases=", ".join(phrases[:20]) or "(none)"
    )
    transcript = "\n".join(
        f"{'LEARNER' if m['role'] == 'user' else 'PARTNER'}: {m['content']}" for m in history[-60:]
    )
    return await _parse(
        system,
        [{"role": "user", "content": f"<session>\n{transcript}\n</session>"}],
        SessionSummary,
        settings.claude_model_chat,
        4000,
    )
