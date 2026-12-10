"""Neural text-to-speech via edge-tts, cached on disk.

edge-tts uses Microsoft Edge's free online voices (no key). It's an unofficial endpoint,
so the frontend falls back to the browser's speechSynthesis if this fails.
"""

import asyncio
import hashlib
import os
import uuid
from collections import defaultdict

import edge_tts

from .config import settings

CACHE = settings.data_dir / "tts"
CACHE.mkdir(parents=True, exist_ok=True)

VOICES = {
    "us": "en-US-AndrewMultilingualNeural",
    "us2": "en-US-AvaMultilingualNeural",
    "gb": "en-GB-SoniaNeural",
    # extra speakers for listening drills: hearing a sound from many voices trains it better (HVPT)
    "us3": "en-US-GuyNeural",
    "us4": "en-US-JennyNeural",
    "gb2": "en-GB-RyanNeural",
    "au": "en-AU-NatashaNeural",
    "ca": "en-CA-ClaraNeural",
}


_locks: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)


async def synthesize(text: str, voice: str = "us", slow: bool = False) -> bytes:
    voice_name = VOICES.get(voice, VOICES["us"])
    rate = "-25%" if slow else "+0%"
    key = hashlib.sha256(f"{voice_name}|{rate}|{text}".encode()).hexdigest()[:32]
    path = CACHE / f"{key}.mp3"
    async with _locks[key]:  # the same phrase requested twice at once is synthesized once
        if not path.exists():
            tmp = CACHE / f"{key}.{uuid.uuid4().hex}.tmp"
            try:
                await edge_tts.Communicate(text, voice_name, rate=rate).save(str(tmp))
                os.replace(tmp, path)
            finally:
                tmp.unlink(missing_ok=True)
    _locks.pop(key, None)
    return path.read_bytes()
