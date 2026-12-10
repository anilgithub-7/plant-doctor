import csv
from datetime import date, timedelta
import io
import uuid

import httpx
from fastapi import Depends, Response, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

from . import db, vlm
from .advisor import DISEASE_INFO, diagnose
from .auth import current_user, router as auth_router
from .cnn import CNNClassifier
from .config import DEV_MODE, FRONTEND_URL, MAX_UPLOAD_MB, OLLAMA_MODEL, UPLOAD_DIR

app = FastAPI(title="Plant Doctor API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR.mkdir(exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.include_router(auth_router)

db.init()
cnn = CNNClassifier()  # loaded once; only used for users who pick the "hybrid" detection method


def ollama_error(e: httpx.HTTPError) -> HTTPException:
    if isinstance(e, httpx.TimeoutException):
        return HTTPException(504, "The AI model took too long to answer. Please try again.")
    if isinstance(e, httpx.HTTPStatusError):
        if e.response.status_code == 404:
            return HTTPException(503, f"AI model '{OLLAMA_MODEL}' is not downloaded. Run: ollama pull {OLLAMA_MODEL}")
        return HTTPException(503, "The AI model could not load. Your computer may be low on memory.")
    return HTTPException(503, "The AI model (Ollama) is not running. Start the Ollama app and try again.")


@app.get("/api/health")
async def health():
    return {"cnn": cnn.available, "vlm": await vlm.is_available(), "vlm_model": OLLAMA_MODEL,
            "classes": len(cnn.class_names), "dev_mode": DEV_MODE}


# ---------------- scans ----------------
async def read_upload(file: UploadFile):
    """Validates an uploaded photo. Returns (stored filename, full image, 448 px JPEG bytes)."""
    if file.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(400, "Please upload a JPG, PNG or WEBP image.")
    data = await file.read()
    if len(data) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(400, f"Image is larger than {MAX_UPLOAD_MB} MB.")
    try:
        image = Image.open(io.BytesIO(data)).convert("RGB")
    except UnidentifiedImageError:
        raise HTTPException(400, "That file is not a readable image.")

    # Saved copy for history (max 1024 px)
    image.thumbnail((1024, 1024))
    buf = io.BytesIO()
    image.save(buf, "JPEG", quality=90)
    filename = f"{uuid.uuid4().hex}.jpg"
    (UPLOAD_DIR / filename).write_bytes(buf.getvalue())
    return filename, image, small_jpeg(image)


def small_jpeg(image) -> bytes:
    """The VLM gets a smaller copy: far fewer image tokens, so much faster on CPU."""
    small = image.copy()
    small.thumbnail((448, 448))
    buf = io.BytesIO()
    small.convert("RGB").save(buf, "JPEG", quality=90)
    return buf.getvalue()


@app.post("/api/scans")
async def create_scan(file: UploadFile = File(...), user=Depends(current_user)):
    filename, image, small = await read_upload(file)
    try:
        result = await diagnose(image, small, cnn, user["detection_mode"] or "open", user["language"] or "en")
    except httpx.HTTPError as e:
        (UPLOAD_DIR / filename).unlink(missing_ok=True)
        raise ollama_error(e)

    scan_id = db.save_scan(user["id"], filename, result)
    return db.get_scan(user["id"], scan_id)


def heuristic_trend(before: dict, after: dict) -> str:
    """Fallback when the vision model can't compare the photos."""
    if after["healthy"]:
        return "improving"
    if after["uncertain"] or after["disease"].lower() != before["disease"].lower():
        return "unclear"
    return "same"


@app.post("/api/scans/{scan_id}/followups")
async def add_followup(scan_id: int, file: UploadFile = File(...), user=Depends(current_user)):
    """A new photo of the same plant: diagnose it, then compare it with the original."""
    original = db.get_scan(user["id"], scan_id)
    if not original:
        raise HTTPException(404, "Scan not found.")
    root_id = original["parent_id"] or original["id"]   # always attach to the first scan
    root = db.get_scan(user["id"], root_id)
    lang = user["language"] or "en"

    filename, image, small = await read_upload(file)
    try:
        result = await diagnose(image, small, cnn, user["detection_mode"] or "open", lang)
        before = small_jpeg(Image.open(UPLOAD_DIR / root["image_url"].rsplit("/", 1)[1]))
        try:
            progress = await vlm.compare(before, small, root, lang)
        except httpx.HTTPError:
            progress = {"trend": "unclear", "summary": "", "next_step": ""}
    except httpx.HTTPError as e:
        (UPLOAD_DIR / filename).unlink(missing_ok=True)
        raise ollama_error(e)
    if progress["trend"] == "unclear":
        progress["trend"] = heuristic_trend(root, {**result, "disease": result["disease"]})

    new_id = db.save_scan(user["id"], filename, result, parent_id=root_id, progress=progress)
    return db.get_scan(user["id"], new_id)


@app.get("/api/scans")
def list_scans(q: str = "", status: str = "", user=Depends(current_user)):
    return db.list_scans(user["id"], q.strip(), status)


@app.get("/api/scans/{scan_id}")
def get_scan(scan_id: int, user=Depends(current_user)):
    scan = db.get_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(404, "Scan not found.")
    scan["messages"] = db.messages(scan_id)
    root_id = scan["parent_id"] or scan["id"]
    scan["root"] = db.get_scan(user["id"], root_id) if scan["parent_id"] else None
    scan["followups"] = db.followups(user["id"], root_id)
    scan["reminders"] = db.list_reminders(user["id"], scan_id=root_id)
    return scan


class NotesIn(BaseModel):
    notes: str


@app.patch("/api/scans/{scan_id}")
def update_scan(scan_id: int, body: NotesIn, user=Depends(current_user)):
    if not db.get_scan(user["id"], scan_id):
        raise HTTPException(404, "Scan not found.")
    db.update_scan_notes(user["id"], scan_id, body.notes[:2000])
    return {"ok": True}


@app.delete("/api/scans/{scan_id}")
def delete_scan(scan_id: int, user=Depends(current_user)):
    image = db.delete_scan(user["id"], scan_id)
    if image:
        (UPLOAD_DIR / image).unlink(missing_ok=True)
    return {"ok": True}


class ChatIn(BaseModel):
    question: str


@app.post("/api/scans/{scan_id}/chat")
async def chat(scan_id: int, body: ChatIn, user=Depends(current_user)):
    scan = db.get_scan(user["id"], scan_id)
    if not scan:
        raise HTTPException(404, "Scan not found.")
    question = body.question.strip()[:1000]
    if not question:
        raise HTTPException(400, "Please type a question.")
    history = db.messages(scan_id)
    try:
        answer = await vlm.chat(question, scan, history, user["language"] or "en")
    except httpx.HTTPError as e:
        raise ollama_error(e)
    db.add_message(scan_id, "user", question)
    db.add_message(scan_id, "assistant", answer)
    return {"answer": answer}


# ---------------- general advisor chatbot ----------------
@app.get("/api/advisor")
def advisor_list(user=Depends(current_user)):
    return db.list_conversations(user["id"])


@app.get("/api/advisor/{conv_id}")
def advisor_get(conv_id: int, user=Depends(current_user)):
    conv = db.get_conversation(user["id"], conv_id)
    if not conv:
        raise HTTPException(404, "Conversation not found.")
    return {**conv, "messages": db.advisor_messages(conv_id)}


class AdvisorIn(BaseModel):
    question: str
    conversation_id: int | None = None


@app.post("/api/advisor")
async def advisor_ask(body: AdvisorIn, user=Depends(current_user)):
    question = body.question.strip()[:2000]
    if not question:
        raise HTTPException(400, "Please type a question.")
    history = []
    if body.conversation_id:
        if not db.get_conversation(user["id"], body.conversation_id):
            raise HTTPException(404, "Conversation not found.")
        history = db.advisor_messages(body.conversation_id)
    recent = [f"{s['plant'] or 'plant'}: {s['disease']}" for s in db.list_scans(user["id"], limit=5)]
    try:
        answer = await vlm.advise(question, history, user["location"] or "", recent, user["language"] or "en")
    except httpx.HTTPError as e:
        raise ollama_error(e)
    conv_id = body.conversation_id or db.create_conversation(user["id"], question)
    db.add_advisor_message(conv_id, "user", question)
    db.add_advisor_message(conv_id, "assistant", answer)
    return {"conversation_id": conv_id, "answer": answer}


@app.delete("/api/advisor/{conv_id}")
def advisor_delete(conv_id: int, user=Depends(current_user)):
    db.delete_conversation(user["id"], conv_id)
    return {"ok": True}


@app.get("/api/scans-export.csv")
def export_csv(user=Depends(current_user)):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["date", "plant", "disease", "confidence", "source", "notes"])
    for s in db.list_scans(user["id"], limit=10000):
        w.writerow([s["created_at"], s["plant"], s["disease"], f"{s['confidence']:.0%}", s["source"], s["notes"] or ""])
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=plant-doctor-scans.csv"})


# ---------------- treatment reminders ----------------
class ReminderIn(BaseModel):
    title: str
    due_date: date
    repeat_days: int = 0
    scan_id: int | None = None


class ReminderPatch(BaseModel):
    done: bool | None = None
    due_date: date | None = None


@app.get("/api/reminders")
def reminders(include_done: bool = False, user=Depends(current_user)):
    return db.list_reminders(user["id"], include_done=include_done)


@app.get("/api/reminders/due-count")
def reminders_due(user=Depends(current_user)):
    return {"count": db.due_reminder_count(user["id"], date.today().isoformat())}


@app.post("/api/reminders")
def add_reminder(body: ReminderIn, user=Depends(current_user)):
    title = body.title.strip()
    if not title:
        raise HTTPException(400, "Please describe the task, e.g. 'Spray neem oil'.")
    if not 0 <= body.repeat_days <= 90:
        raise HTTPException(400, "Repeat must be between 0 and 90 days.")
    if body.scan_id and not db.get_scan(user["id"], body.scan_id):
        raise HTTPException(404, "Scan not found.")
    rid = db.add_reminder(user["id"], title, body.due_date.isoformat(), body.repeat_days, body.scan_id)
    return db.get_reminder(user["id"], rid)


@app.patch("/api/reminders/{rid}")
def update_reminder(rid: int, body: ReminderPatch, user=Depends(current_user)):
    r = db.get_reminder(user["id"], rid)
    if not r:
        raise HTTPException(404, "Reminder not found.")
    if body.done and r["repeat_days"]:
        # Repeating task: completing it moves it to the next date instead of closing it.
        nxt = max(date.fromisoformat(r["due_date"]), date.today()) + timedelta(days=r["repeat_days"])
        db.update_reminder(user["id"], rid, due_date=nxt.isoformat())
    elif body.done is not None:
        db.update_reminder(user["id"], rid, done=int(body.done))
    if body.due_date:
        db.update_reminder(user["id"], rid, due_date=body.due_date.isoformat())
    return db.get_reminder(user["id"], rid)


@app.delete("/api/reminders/{rid}")
def delete_reminder(rid: int, user=Depends(current_user)):
    db.delete_reminder(user["id"], rid)
    return {"ok": True}


@app.get("/api/stats")
def stats(user=Depends(current_user)):
    return db.stats(user["id"])


# ---------------- disease library (public) ----------------
@app.get("/api/diseases")
def diseases():
    return [{"id": k, **v} for k, v in DISEASE_INFO.items()]


@app.get("/api/diseases/{disease_id}")
def disease(disease_id: str):
    if disease_id not in DISEASE_INFO:
        raise HTTPException(404, "Disease not found.")
    return {"id": disease_id, **DISEASE_INFO[disease_id]}
