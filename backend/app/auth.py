"""Telegram Mini App authentication: validate initData signed with the bot token.

https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
"""

import hashlib
import hmac
import json
import time
from urllib.parse import parse_qsl

from fastapi import Depends, Header, HTTPException
from sqlalchemy.exc import IntegrityError

from .config import settings
from .db import AsyncSession, User, get_session

MAX_AGE_SECONDS = 7 * 24 * 3600


def validate_init_data(init_data: str, bot_token: str) -> dict:
    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop("hash", None)
    if not received_hash:
        raise ValueError("no hash")
    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret, data_check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received_hash):
        raise ValueError("bad hash")
    if time.time() - int(pairs.get("auth_date", "0")) > MAX_AGE_SECONDS:
        raise ValueError("expired")
    return json.loads(pairs["user"])


async def current_user(
    x_telegram_init_data: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
) -> User:
    if x_telegram_init_data and settings.bot_token:
        try:
            tg_user = validate_init_data(x_telegram_init_data, settings.bot_token)
        except (ValueError, KeyError) as e:
            raise HTTPException(401, f"invalid initData: {e}")
        user_id, first_name = int(tg_user["id"]), tg_user.get("first_name", "")
    elif settings.dev_user_id and not settings.bot_token:
        user_id, first_name = settings.dev_user_id, "Dev"
    else:
        raise HTTPException(401, "open this app from Telegram")

    if not settings.is_allowed(user_id):
        raise HTTPException(403, f"access denied for user {user_id}")
    return await get_or_create_user(session, user_id, first_name)


async def get_or_create_user(session: AsyncSession, user_id: int, first_name: str) -> User:
    user = await session.get(User, user_id)
    if user is None:
        session.add(User(id=user_id, first_name=first_name))
        try:
            await session.commit()
        except IntegrityError:  # created concurrently by a parallel request
            await session.rollback()
        user = await session.get(User, user_id)
    return user
