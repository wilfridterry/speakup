from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    bot_token: str = ""
    # Public HTTPS URL of the mini app, e.g. https://anki.example.com
    webapp_url: str = ""

    data_dir: Path = Path("./data")
    database_url: str = ""  # default: sqlite in data_dir

    # Card generation is rare and quality matters: strongest model.
    claude_model_cards: str = "claude-opus-5-5"
    # how hard the card model thinks: low/medium/high. "low" ≈ 1/3 cheaper, cards barely change
    claude_effort_cards: str = "low"
    # Conversation tutor runs every turn: fast and cheap model.
    claude_model_chat: str = "claude-haiku-5-5"

    # Local speech recognition (faster-whisper): tiny.en | base.en | small.en | medium.en
    # small.en recognizes accented speech noticeably better but is ~3x slower on CPU.
    whisper_model: str = "base.en"
    speech_enabled: bool = True

    # Learning settings
    # New phrases per day. Each phrase's "speaking" card arrives the next day on top of this,
    # so the real number of new cards per day is about twice as many.
    new_phrases_per_day: int = 10
    desired_retention: float = 0.9
    # Learning cards due within this window are shown in the same session (like Anki's "learn ahead")
    learn_ahead_minutes: int = 20

    # Who may use the app/bot (Telegram user ids, comma-separated). Empty = nobody but the dev user.
    # Your id: send /start to the bot, it will tell you.
    allowed_user_ids: str = ""
    # Per-user daily caps — protection against runaway costs
    ai_calls_per_day: int = 300
    speech_calls_per_day: int = 500

    # Local development without Telegram: requests without initData are treated as this user id.
    # Only honoured when BOT_TOKEN is empty, so it can't leak into a real deployment.
    dev_user_id: int | None = None

    frontend_dist: Path = Path("../frontend/dist")

    @property
    def allowed_ids(self) -> set[int]:
        return {int(x) for x in self.allowed_user_ids.replace(" ", "").split(",") if x}

    def is_allowed(self, user_id: int) -> bool:
        return user_id in self.allowed_ids or (not self.bot_token and user_id == self.dev_user_id)

    @property
    def db_url(self) -> str:
        return self.database_url or f"sqlite+aiosqlite:///{self.data_dir / 'anki.db'}"


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
