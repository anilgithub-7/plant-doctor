"""Diagnosis. "open" mode: vision model only. "hybrid" mode: CNN first, vision model fallback."""
import json

from . import vlm
from .config import CNN_THRESHOLD, DISEASE_INFO_PATH

DISEASE_INFO = json.loads(DISEASE_INFO_PATH.read_text()) if DISEASE_INFO_PATH.exists() else {}
ADVICE_KEYS = ["symptoms", "cause", "treatment_organic", "treatment_chemical", "prevention"]


def split_class_name(name: str):
    """'Tomato___Late_blight' -> ('Tomato', 'Late blight')"""
    if "___" in name:
        plant, disease = name.split("___", 1)
    else:
        plant, disease = "", name
    plant = plant.replace("_", " ").replace(",", "").strip()
    disease = disease.replace("_", " ").strip()
    if disease.lower() == "healthy":
        disease = "Healthy"
    return plant, disease


async def diagnose(image, image_bytes: bytes, cnn, mode: str = "open", lang: str = "en") -> dict:
    # In "open" mode the CNN is not consulted at all and the vision model gets no list of
    # candidate diseases: it names what it sees, in its own words.
    top3 = cnn.predict(image) if (mode == "hybrid" and cnn.available) else []

    if top3 and top3[0][1] >= CNN_THRESHOLD:
        class_name, confidence = top3[0]
        plant, disease = split_class_name(class_name)
        info = DISEASE_INFO.get(class_name)
        if info:
            advice = {k: info.get(k, "") for k in ADVICE_KEYS}
            if lang == "ne":
                advice = await vlm.translate_advice(advice)
            plant, disease = info.get("plant", plant), info.get("name", disease)
        else:
            # Known class but no written advice yet: let the VLM write it.
            v = await vlm.analyze(image_bytes, cnn_hints=top3[:1], lang=lang)
            advice = {k: v[k] for k in ADVICE_KEYS}
        source = "cnn"
    else:
        v = await vlm.analyze(image_bytes, cnn_hints=top3 or None, lang=lang)
        plant, disease, confidence = v["plant"], v["disease"], v["confidence"]
        advice = {k: v[k] for k in ADVICE_KEYS}
        source = "vlm"

    return {
        "plant": plant,
        "disease": disease,
        "confidence": round(confidence, 3),
        "source": source,
        "uncertain": disease.lower() == "unknown" or confidence < 0.5,
        "healthy": disease.lower() == "healthy",
        "advice": advice,
        "top3": [[split_class_name(n)[1], round(p, 3)] for n, p in top3],
    }
