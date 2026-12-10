import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
ML_DIR = BASE_DIR / "ml"

MODEL_PATH = Path(os.getenv("MODEL_PATH", ML_DIR / "model.onnx"))
CLASS_NAMES_PATH = Path(os.getenv("CLASS_NAMES_PATH", ML_DIR / "class_names.json"))
DISEASE_INFO_PATH = ML_DIR / "disease_info.json"
DB_PATH = Path(os.getenv("DB_PATH", BASE_DIR / "scans.db"))
UPLOAD_DIR = BASE_DIR / "uploads"

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")
# qwen2.5vl:7b needs a GPU with ~8 GB of VRAM. On a CPU-only machine set OLLAMA_MODEL=qwen2.5vl:3b
# (much weaker at naming diseases, and slow).
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5vl:3b")
# Text-only questions (scan chat and the advisor) can use a different model. A model with
# stronger multilingual training writes much better Nepali, e.g. CHAT_MODEL=gemma3:4b
# (or gemma3:12b on an 8 GB GPU). Defaults to the vision model.
CHAT_MODEL = os.getenv("CHAT_MODEL", OLLAMA_MODEL)

# Detection method is chosen per user in Settings:
#   "open"   – vision model only, no predefined disease list (default for new accounts)
#   "hybrid" – the 38-class CNN answers first when confident, the vision model handles the rest
# In hybrid mode, CNN answers at or above this confidence are trusted; below it we ask the VLM.
CNN_THRESHOLD = float(os.getenv("CNN_THRESHOLD", "0.85"))
MAX_UPLOAD_MB = 5

# ---- Auth ----
def _secret_key() -> str:
    """Use SECRET_KEY from the environment, otherwise a random key stored in backend/.secret_key."""
    if os.getenv("SECRET_KEY"):
        return os.environ["SECRET_KEY"]
    path = BASE_DIR / ".secret_key"
    if not path.exists():
        path.write_text(secrets.token_urlsafe(48))
    return path.read_text().strip()

SECRET_KEY = _secret_key()
TOKEN_HOURS = int(os.getenv("TOKEN_HOURS", "72"))
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

# ---- Email ----
# Verification and password-reset emails are sent from this Gmail account.
# Gmail needs an App Password (Google Account -> Security -> 2-Step Verification -> App passwords),
# not the normal password. Put it in the SMTP_PASSWORD environment variable or in backend/.smtp_password.
# Without a password the app runs in development mode: emails are printed to the console and the
# link is shown on screen instead.
def _smtp_password() -> str:
    if os.getenv("SMTP_PASSWORD"):
        return os.environ["SMTP_PASSWORD"]
    path = BASE_DIR / ".smtp_password"
    return path.read_text().strip().replace(" ", "") if path.exists() else ""

SMTP_USER = os.getenv("SMTP_USER", "manjeetbudhathoki321@gmail.com")
SMTP_PASSWORD = _smtp_password()
SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_FROM = os.getenv("SMTP_FROM", f"Plant Doctor <{SMTP_USER}>")
DEV_MODE = not (SMTP_HOST and SMTP_PASSWORD)
