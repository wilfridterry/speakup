"""Telegram bot: opens the mini app, saves phrases you send it, sends daily reminders."""

import asyncio
import html
import json
import logging

from aiogram import Bot, Dispatcher, F
from aiogram.filters import CommandStart
from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    MenuButtonWebApp,
    Message,
    WebAppInfo,
)
from sqlalchemy import select

from . import ai, analytics, limits, services
from .auth import get_or_create_user
from .config import settings
from .db import Event, Session, User, utcnow

log = logging.getLogger(__name__)
dp = Dispatcher()


def app_keyboard(text: str = "📚 Открыть тренажёр") -> InlineKeyboardMarkup | None:
    if not settings.webapp_url.startswith("https://"):
        return None  # Telegram only accepts https mini app URLs
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text=text, web_app=WebAppInfo(url=settings.webapp_url))]]
    )


async def get_user(session, tg_user) -> User:
    return await get_or_create_user(session, tg_user.id, tg_user.first_name or "")


@dp.message(CommandStart())
async def start(message: Message):
    if not settings.is_allowed(message.from_user.id):
        await message.answer(
            f"Это личный бот. Твой Telegram ID: <code>{message.from_user.id}</code>\n"
            "Если это твой бот, добавь этот ID в ALLOWED_USER_IDS в .env и перезапусти.",
            parse_mode="HTML",
        )
        return
    async with Session() as session:
        await get_user(session, message.from_user)
    await message.answer(
        "Привет! Это тренажёр разговорного английского.\n\n"
        "• Выбираешь тему, и ИИ делает карточки с живыми фразами\n"
        "• Каждый день повторяешь то, что пора повторить, и отвечаешь вслух\n"
        "• Тренируешь фразы в ролевых диалогах с ИИ\n"
        "• Следишь за прогрессом: память, точность, темп речи\n\n"
        "💡 Пришли мне любое слово или фразу на английском или русском, "
        "и я сделаю из неё карточку во «Входящих».",
        reply_markup=app_keyboard(),
    )


@dp.message(F.text & ~F.text.startswith("/"))
async def save_phrase(message: Message):
    if not settings.is_allowed(message.from_user.id):
        return  # strangers get no reply and cost nothing
    try:
        limits.hit("ai", message.from_user.id)
    except limits.LimitExceeded:
        await message.answer("На сегодня лимит карточек исчерпан, продолжим завтра.")
        return
    text = message.text.strip()[:500]
    async with Session() as session:
        level = (await get_user(session, message.from_user)).level
    status = await message.answer("✍️ Делаю карточку…")
    try:
        note = await ai.card_from_text(text, level)
    except Exception as err:
        if not isinstance(err, ai.AIError):
            log.exception("card_from_text failed")
        await status.edit_text("😕 Не получилось сделать карточку, попробуй ещё раз.")
        return
    async with Session() as session:
        user = await get_user(session, message.from_user)
        _, added = await services.add_to_inbox(session, user, note.model_dump())
    e = html.escape
    if not added:
        await status.edit_text(f"👌 <b>{e(note.en)}</b> уже есть в твоих карточках.", parse_mode="HTML")
        return
    body = f"✅ Добавил во «Входящие»:\n\n<b>{e(note.en)}</b> — {e(note.ru)}\n<i>{e(note.example_en)}</i>"
    if note.tip:
        body += f"\n\n💡 {e(note.tip)}"
    await status.edit_text(body, parse_mode="HTML")


# Rotate the wording: the same nudge every day stops working. No guilt-tripping.
REMINDERS = [
    "🗣 На очереди {todo_cards}, ~{mins} мин. Скажи их вслух, так они быстрее станут твоими.",
    "☕ Минутка английского? {todo_cards}, ~{mins} мин.",
    "🎯 На сегодня: {due} повторить, {new} новых. Это ~{mins} мин.",
    "🧠 Самое время повторить, пока фразы не забылись: {todo_cards}, ~{mins} мин.",
    "⚡ Нет времени? Хватит и 3 минут: открой «Быстро» и повтори самое важное.",
]


def plural_ru(n: int, one: str, few: str, many: str) -> str:
    if n % 10 == 1 and n % 100 != 11:
        return f"{n} {one}"
    if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        return f"{n} {few}"
    return f"{n} {many}"


def reminder_text(c: dict, st: dict, day: int) -> str:
    todo = c["due"] + c["new"]
    text = REMINDERS[day % len(REMINDERS)].format(
        todo_cards=plural_ru(todo, "карточка", "карточки", "карточек"),
        due=c["due"], new=c["new"], mins=max(1, todo // 6),
    )
    if st["streak"] >= 3:
        text = f"🔥 {st['streak']} дн. подряд.\n{text}"
    return text


async def reminder_loop(bot: Bot):
    while True:
        try:
            await send_reminders(bot)
        except Exception:
            log.exception("reminder loop failed")
        await asyncio.sleep(300)


async def send_reminders(bot: Bot):
    now = utcnow()
    async with Session() as session:
        users = (await session.scalars(select(User).where(User.reminder_hour.is_not(None)))).all()
        for user in users:
            if not settings.is_allowed(user.id):
                continue
            today = services.local_date(user, now)
            local_hour = (now.hour * 60 + now.minute + user.utc_offset_minutes) // 60 % 24
            if local_hour == user.reminder_hour and today.weekday() == 6:
                await send_weekly_report(bot, session, user, today)
            if local_hour != user.reminder_hour or user.last_reminded_on == today:
                continue
            c = await services.counts(session, user)
            st = await services.stats(session, user)
            user.last_reminded_on = today
            await session.commit()
            if st["studied_today"] or (c["due"] + c["new"]) == 0:
                continue
            try:
                await bot.send_message(
                    user.id, reminder_text(c, st, today.toordinal()), reply_markup=app_keyboard("▶️ Начать")
                )
            except Exception:
                log.warning("cannot message user %s", user.id)


async def send_weekly_report(bot: Bot, session, user, today) -> None:
    """Sunday: progress for the week, once (remembered as an event)."""
    week = today.isoformat()
    sent = await session.scalars(
        select(Event).where(Event.user_id == user.id, Event.kind == "weekly_sent").order_by(Event.id.desc()).limit(1)
    )
    last = sent.first()
    if last is not None and json.loads(last.data).get("week") == week:
        return
    rep = await analytics.report(session, user)
    if not any(w["reviews"] or w["chat_turns"] for w in rep["weekly"][-2:]):
        return  # nothing to report
    await analytics.log_now(session, user.id, "weekly_sent", week=week)
    try:
        await bot.send_message(
            user.id,
            analytics.weekly_report_text(rep),
            parse_mode="HTML",
            reply_markup=app_keyboard("📈 Подробнее"),
        )
    except Exception:
        log.warning("cannot send weekly report to %s", user.id)


async def run_bot():
    """Runs forever: a bad token or Telegram being unreachable at boot must not kill the bot for good."""
    if not settings.bot_token:
        log.warning("BOT_TOKEN not set — bot disabled")
        return
    if not settings.allowed_ids:
        log.warning("ALLOWED_USER_IDS is empty — the bot will only tell people their id")
    try:
        bot = Bot(settings.bot_token)
    except Exception:
        log.error("BOT_TOKEN looks malformed — bot disabled. Copy it again from @BotFather")
        return
    reminders = asyncio.create_task(reminder_loop(bot))
    delay = 5
    try:
        while True:
            try:
                if app_keyboard():
                    await bot.set_chat_menu_button(
                        menu_button=MenuButtonWebApp(text="Учить", web_app=WebAppInfo(url=settings.webapp_url))
                    )
                await dp.start_polling(bot, handle_signals=False)
                return
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("bot failed (check BOT_TOKEN / network), retrying in %ss", delay)
                await asyncio.sleep(delay)
                delay = min(delay * 2, 300)
    finally:
        reminders.cancel()
        await bot.session.close()
