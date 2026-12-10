"""Local vision-language model via Ollama."""
import base64
import json

import httpx

from .config import CHAT_MODEL, OLLAMA_MODEL, OLLAMA_URL

ANALYZE_PROMPT = """You are an experienced plant pathologist examining a photo of a plant.
Work through it step by step:
1. Identify the plant from the leaf shape, edges, veins and texture.
2. Describe exactly what you see: colour, shape, size and pattern of any spots, lesions, rings,
   mould, yellowing, curling, holes or insects.
3. From those symptoms, name the most likely disease, pest or nutrient deficiency, using its common name.
   Give your best diagnosis even if you are not certain, and reflect your doubt in "confidence".
{hint}
If the plant looks healthy, set "disease" to "Healthy".
Only set "disease" to "Unknown" if the image is not a plant or is far too blurry to see.

Reply with ONLY a JSON object with these keys:
"plant", "symptoms" (what you observed), "disease", "confidence" ("low", "medium" or "high"),
"cause", "treatment_organic", "treatment_chemical", "prevention".
Keep each text value to 1-3 short, practical sentences."""

# Answers in Nepali: field names and the plant/disease name stay in English so the app can
# store, search and match them; everything the farmer reads is written in Nepali.
NEPALI_JSON = ('\nWrite "plant" and "disease" in English. Write every other text value in Nepali '
               '(Devanagari script), in simple words a farmer understands.')
NEPALI_TEXT = "\nAlways reply in Nepali (Devanagari script), in simple words a farmer understands."


def _lang_json(lang):
    return NEPALI_JSON if lang == "ne" else ""


def reply_lang(question: str, lang: str) -> str:
    """Answer in Nepali if the user set Nepali OR typed the question in Devanagari."""
    return "ne" if lang == "ne" or any("ऀ" <= ch <= "ॿ" for ch in question) else lang


def _lang_text(lang):
    return NEPALI_TEXT if lang == "ne" else ""


CONFIDENCE_MAP = {"low": 0.4, "medium": 0.65, "high": 0.85}
FIELDS = ["plant", "disease", "symptoms", "cause", "treatment_organic", "treatment_chemical", "prevention"]





# Small models writing a language they saw little of (e.g. Nepali) can fall into a loop and
# repeat one phrase until the length limit. These options discourage repetition and cap length.
GEN_OPTIONS = {"temperature": 0.4, "repeat_penalty": 1.25, "repeat_last_n": 256, "num_predict": 700}


def trim_repetition(text: str, min_len: int = 12) -> str:
    """Cuts the text where a phrase starts repeating over and over (a generation loop)."""
    n = len(text)
    for size in range(min_len, 120):
        for start in range(0, n - size * 3):
            chunk = text[start:start + size]
            if text[start + size:start + size * 2] == chunk and text[start + size * 2:start + size * 3] == chunk:
                cut = text[:start + size].rstrip(" ,;:र")
                return cut + ("।" if any("ऀ" <= ch <= "ॿ" for ch in cut) else "…")
    return text


async def _chat(messages, json_mode=False, timeout=300, model=None):
    payload = {"model": model or OLLAMA_MODEL, "messages": messages, "stream": False, "options": GEN_OPTIONS}
    if json_mode:
        payload["format"] = "json"
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(f"{OLLAMA_URL}/api/chat", json=payload)
        r.raise_for_status()
        return r.json()["message"]["content"]




async def analyze(image_bytes: bytes, cnn_hints=None, lang="en") -> dict:
    hint = ""
    if cnn_hints:
        guesses = ", ".join(f"{name} ({p:.0%})" for name, p in cnn_hints)
        hint = f"A classifier's uncertain guesses were: {guesses}. Use them only if they match what you see."

    image_b64 = base64.b64encode(image_bytes).decode()
    messages = [{"role": "user", "content": ANALYZE_PROMPT.format(hint=hint) + _lang_json(lang), "images": [image_b64]}]

    data = {}
    for _ in range(2):  # retry once if the model returns bad JSON
        try:
            data = json.loads(await _chat(messages, json_mode=True))
            break
        except json.JSONDecodeError:
            continue

    result = {k: str(data.get(k, "")).strip() for k in FIELDS}
    result["disease"] = result["disease"] or "Unknown"
    result["confidence"] = CONFIDENCE_MAP.get(str(data.get("confidence", "low")).lower(), 0.4)
    return result




async def chat(question: str, scan: dict, history=(), lang="en") -> str:
    context = (
        f"The user scanned a {scan['plant'] or 'plant'} and it was diagnosed with: {scan['disease']}.\n"
        f"Advice already given: {json.dumps(scan['advice'])}\n"
        "Answer the user's question briefly (under 120 words) and practically, as an agronomist would. "
        "If chemical use is involved, remind them to follow the product label."
    ) + _lang_text(reply_lang(question, lang))
    messages = [{"role": "system", "content": context}]
    messages += [{"role": m["role"], "content": m["content"]} for m in list(history)[-6:]]
    messages.append({"role": "user", "content": question})
    return trim_repetition((await _chat(messages, timeout=300, model=CHAT_MODEL)).strip())


ADVISOR_PROMPT = """You are Plant Doctor, a friendly, practical agronomist and plant-health advisor.
Help with crop diseases, pests, nutrient deficiencies, watering, soil, fertiliser, planting and harvest timing.
Answer clearly in under 200 words, with short steps where useful. Prefer safe, organic options first.
If chemicals are involved, tell the user to follow the product label and local regulations.
If a question needs a photo to answer, suggest using the New diagnosis page.
If a question is unrelated to plants, farming or gardening, politely say you can only help with plants.
{context}"""


async def advise(question: str, history=(), location: str = "", recent=(), lang="en") -> str:
    context = ""
    if location:
        context += f"The user farms or gardens in: {location}. Consider the local climate.\n"
    if recent:
        context += "Their recent scan results: " + "; ".join(recent) + ".\n"
    messages = [{"role": "system", "content": ADVISOR_PROMPT.format(context=context) + _lang_text(reply_lang(question, lang))}]
    messages += [{"role": m["role"], "content": m["content"]} for m in list(history)[-10:]]
    messages.append({"role": "user", "content": question})
    return trim_repetition((await _chat(messages, timeout=300, model=CHAT_MODEL)).strip())


COMPARE_PROMPT = """You are a plant pathologist checking whether a sick plant is recovering.
The FIRST image is the earlier photo, the SECOND image is the new photo of the same plant.
The earlier diagnosis was: {disease} on {plant}.
Compare the visible symptoms (number and size of spots or lesions, yellowing, wilting, new healthy growth).
Reply with ONLY a JSON object with these keys:
"trend": one of "improving", "same", "worse",
"summary": 1-2 sentences on what changed,
"next_step": 1 sentence on what the grower should do now."""


async def compare(before: bytes, after: bytes, scan: dict, lang="en") -> dict:
    """Before/after comparison of two photos of the same plant."""
    prompt = COMPARE_PROMPT.format(disease=scan["disease"], plant=scan["plant"] or "the plant") + _lang_json(lang)
    images = [base64.b64encode(b).decode() for b in (before, after)]
    data = {}
    for _ in range(2):
        try:
            data = json.loads(await _chat([{"role": "user", "content": prompt, "images": images}], json_mode=True))
            break
        except json.JSONDecodeError:
            continue
    trend = str(data.get("trend", "")).lower().strip()
    return {
        "trend": trend if trend in ("improving", "same", "worse") else "unclear",
        "summary": str(data.get("summary", "")).strip(),
        "next_step": str(data.get("next_step", "")).strip(),
    }


async def translate_advice(advice: dict) -> dict:
    """Translates the written CNN advice (English) into Nepali, keeping the same keys."""
    prompt = ("Translate the values of this JSON object into simple Nepali (Devanagari script). "
              "Keep the keys exactly the same. Reply with ONLY the JSON object.\n" + json.dumps(advice))
    try:
        data = json.loads(await _chat([{"role": "user", "content": prompt}], json_mode=True, timeout=180))
        return {k: str(data.get(k) or v) for k, v in advice.items()}
    except (json.JSONDecodeError, AttributeError):
        return advice


async def is_available() -> bool:
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            r = await client.get(f"{OLLAMA_URL}/api/tags")
            return r.status_code == 200
    except httpx.HTTPError:
        return False
