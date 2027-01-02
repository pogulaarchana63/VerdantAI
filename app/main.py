from pathlib import Path
import io
import json
import logging
import re
from functools import lru_cache

import numpy as np
import tensorflow as tf
import os
from pathlib import Path
from dotenv import load_dotenv
from openai import OpenAI

logger = logging.getLogger(__name__)
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
import os
from pathlib import Path
from dotenv import load_dotenv
from openai import OpenAI

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

llm_client = OpenAI(
    api_key=os.getenv("OPENAI_API_KEY"),
    base_url=os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1"),
)

APP_DIR = Path(__file__).resolve().parent
STATIC_DIR = APP_DIR / "static"
UI_PHRASES = json.loads((STATIC_DIR / "languages.json").read_text(encoding="utf-8"))
CROP_REFERENCE = json.loads((STATIC_DIR / "crop-reference.json").read_text(encoding="utf-8"))
TREATMENTS = json.loads((STATIC_DIR / "treatment-guidance.json").read_text(encoding="utf-8"))
MODEL_DIR = APP_DIR.parent / "models"

MODEL_PATH = MODEL_DIR / "plant_model.keras"
LABELS_PATH = MODEL_DIR / "labels.json"

app = FastAPI(title="VerdantAI Plant Health")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

if not MODEL_PATH.exists():
    raise FileNotFoundError(f"Model file not found: {MODEL_PATH}")
if not LABELS_PATH.exists():
    raise FileNotFoundError(f"Labels file not found: {LABELS_PATH}")

model = tf.keras.models.load_model(MODEL_PATH)

with open(LABELS_PATH, "r", encoding="utf-8") as file:
    labels = json.load(file)


@app.get("/")
def home():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health():
    return {"status": "ok", "classes": len(labels)}


@app.get("/api/crop-reference")
def crop_reference(crop: str = "", query: str = ""):
    crop_filter = crop.strip().casefold()
    search = query.strip().casefold()
    records = [
        record for record in CROP_REFERENCE["records"]
        if (not crop_filter or record["crop"].casefold() == crop_filter)
        and (not search or search in (record["crop"] + " " + record["category"]).casefold())
    ]
    return {"source": CROP_REFERENCE["source"], "note": CROP_REFERENCE["note"], "records": records}


def valid_language(value):
    return isinstance(value, str) and 1 <= len(value) <= 48 and all(
        character.isalpha() or character in " -()" for character in value
    )


def treatment_matches(question):
    normalized = re.sub(r"[^a-z0-9]+", " ", question.casefold()).strip()
    def contains(term):
        term = re.sub(r"[^a-z0-9]+", " ", term.casefold()).strip()
        return bool(term) and (" " + term + " ") in (" " + normalized + " ")
    return [item for item in TREATMENTS if contains(item["crop"])
            and any(contains(condition) for condition in item["conditions"])]


@lru_cache(maxsize=32)
def translate_ui(language):
    response = llm_client.chat.completions.create(
        model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
        messages=[
            {"role": "system", "content": (
                "Translate the values of the provided JSON object into the requested language. "
                "Return a JSON object with the exact same keys and translated string values. "
                "Preserve product names and all placeholders such as {count} exactly. "
                "The language is a language name only."
            )},
            {"role": "user", "content": json.dumps(
                {"language": language, "phrases": {key: key for key in UI_PHRASES}},
                ensure_ascii=False
            )},
        ],
        response_format={"type": "json_object"},
    )
    translated = json.loads(response.choices[0].message.content)
    return {key: value for key in UI_PHRASES
            if isinstance(value := translated.get(key), str) and 0 < len(value) <= 1000}


@app.post("/api/ui-language")
def ui_language(payload: dict):
    language = payload.get("language")
    if not valid_language(language):
        raise HTTPException(400, "Enter a valid language name.")
    try:
        return {"phrases": translate_ui(language.strip())}
    except Exception as error:
        raise HTTPException(503, "Translation is currently unavailable. Try Hindi, Telugu or English.") from error


@app.post("/api/scan")
async def scan(image: UploadFile = File(...)):
    if image.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(400, "Upload a JPG, PNG, or WebP image.")

    contents = await image.read()
    if len(contents) > 8 * 1024 * 1024:
        raise HTTPException(413, "Image must be 8 MB or smaller.")

    try:
        picture = Image.open(io.BytesIO(contents)).convert("RGB").resize((224, 224))
    except (UnidentifiedImageError, OSError):
        raise HTTPException(400, "Could not read that image.")

    batch = np.expand_dims(np.asarray(picture, dtype=np.float32), axis=0)
    probabilities = model.predict(batch, verbose=0)[0]
    top_indices = np.argsort(probabilities)[::-1][:3]

    return {
        "notice": "Possible condition only. Ask an agricultural expert to confirm.",
        "predictions": [
            {
                "label": labels[int(index)],
                "confidence": round(float(probabilities[index]), 4),
            }
            for index in top_indices
        ],
    }


@app.post("/api/assistant")
def assistant(payload: dict):
    question = str(payload.get("question", "")).strip()

    if not question:
        raise HTTPException(400, "Enter a plant health question.")

    if len(question) > 3000:
        raise HTTPException(400, "Question is too long.")

    languages = {
        "en": "English",
        "te": "Telugu",
        "hi": "Hindi",
    }

    requested = payload.get("language", "en")
    language = languages.get(requested, requested if valid_language(requested) else "English") if isinstance(requested, str) else "English"
    matches = treatment_matches(question)

    try:
        response = llm_client.chat.completions.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are VerdantAI, a plant health assistant. "
                        f"Reply in {language}. "
                        "Give simple, practical agricultural guidance. "
                        "Explain possible causes and ask about symptoms. "
                        "Avoid claiming a disease is confirmed. "
                        "Recommend a local agricultural expert when needed. "
                        "Only name pesticide products or active ingredients if present in the supplied "
                        "crop-specific reference. Never invent dosages or application schedules. "
                        "If no reference matches, recommend local confirmation and nonchemical monitoring. "
                        "Explain that current crop labels, protective equipment and waiting periods must be checked. "
                        "Reference data: " + json.dumps(matches, ensure_ascii=False)
                    ),
                },
                {
                    "role": "user",
                    "content": question,
                },
            ],
        )

        return {"answer": response.choices[0].message.content,
                "references": [{"name": item["sourceName"], "url": item["source"]} for item in matches]}

    except Exception as error:
        code = getattr(error, "code", None)
        known_code = code if isinstance(code, str) and code in {"insufficient_quota", "rate_limit_exceeded", "billing_hard_limit_reached"} else "unknown"
        if known_code == "unknown" and getattr(error, "status_code", None) == 429:
            description = str(error).lower()
            if any(term in description for term in ("quota", "billing", "credit", "balance")):
                known_code = "quota_or_billing"
            elif "rate limit" in description or "too many requests" in description:
                known_code = "rate_limit_exceeded"
        logger.warning(
            "Assistant request failed: %s (status=%s, code=%s)",
            type(error).__name__,
            getattr(error, "status_code", "unavailable"),
            known_code,
        )
        if getattr(error, "status_code", None) == 429:
            raise HTTPException(
                status_code=503,
                detail="The AI provider has reached a usage limit. Please try again later.",
            ) from error
        raise HTTPException(
            status_code=503,
            detail="The AI assistant is unavailable. Please try again later.",
        )
