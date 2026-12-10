import os
import tempfile

os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="speakup-tests-")
os.environ["BOT_TOKEN"] = ""
os.environ["DEV_USER_ID"] = "1"
os.environ["ALLOWED_USER_IDS"] = ""
os.environ["SPEECH_ENABLED"] = "false"
os.environ["ANTHROPIC_API_KEY"] = "test"
