"""Accounts: register, email verification, login (JWT), password reset, profile."""
import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from . import db, mailer
from .config import DEV_MODE, FRONTEND_URL, SECRET_KEY, TOKEN_HOURS

router = APIRouter(prefix="/api/auth", tags=["auth"])
bearer = HTTPBearer(auto_error=False)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ---------------- helpers ----------------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def check_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode(), hashed.encode())


def validate_password(pw: str):
    if len(pw) < 8 or not re.search(r"[A-Za-z]", pw) or not re.search(r"\d", pw):
        raise HTTPException(400, "Password must be at least 8 characters and include a letter and a number.")


def make_jwt(user_id: int) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)
    return jwt.encode({"sub": str(user_id), "exp": exp}, SECRET_KEY, algorithm="HS256")


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def issue_email_token(user_id: int, purpose: str, hours: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()
    db.save_token(_hash(token), user_id, purpose, expires)
    return token


def send_verification(user) -> str:
    token = issue_email_token(user["id"], "verify", hours=24)
    link = f"{FRONTEND_URL}/verify-email?token={token}"
    mailer.send(
        user["email"], "Confirm your email – Plant Doctor", f"Welcome, {user['name']}",
        "Confirm your email address to start diagnosing your plants. This link expires in 24 hours.",
        "Confirm email", link,
    )
    return link


def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer)):
    if not cred:
        raise HTTPException(401, "Please sign in.")
    try:
        payload = jwt.decode(cred.credentials, SECRET_KEY, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    user = db.user_by_id(int(payload["sub"]))
    if not user:
        raise HTTPException(401, "Account not found.")
    return user


def dev(extra: dict) -> dict:
    """In dev mode (no SMTP), return email links so the UI can show them."""
    return extra if DEV_MODE else {}


# ---------------- schemas ----------------
class RegisterIn(BaseModel):
    name: str
    email: str
    password: str


class LoginIn(BaseModel):
    email: str
    password: str


class EmailIn(BaseModel):
    email: str


class TokenIn(BaseModel):
    token: str


class ResetIn(BaseModel):
    token: str
    password: str


class ProfileIn(BaseModel):
    name: str | None = None
    location: str | None = None
    detection_mode: str | None = None
    language: str | None = None


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str


class DeleteIn(BaseModel):
    password: str


# ---------------- routes ----------------
@router.post("/register")
def register(body: RegisterIn):
    name, email = body.name.strip(), body.email.strip().lower()
    if len(name) < 2:
        raise HTTPException(400, "Please enter your name.")
    if not EMAIL_RE.match(email):
        raise HTTPException(400, "Please enter a valid email address.")
    validate_password(body.password)
    if db.user_by_email(email):
        raise HTTPException(409, "An account with this email already exists.")
    uid = db.create_user(name, email, hash_password(body.password))
    link = send_verification(db.user_by_id(uid))
    return {"message": "Account created. Check your email to verify it."} | dev({"dev_link": link})


@router.post("/verify-email")
def verify_email(body: TokenIn):
    uid = db.use_token(_hash(body.token), "verify")
    if not uid:
        raise HTTPException(400, "This verification link is invalid or has expired.")
    db.update_user(uid, verified=1)
    user = db.user_by_id(uid)
    return {"token": make_jwt(uid), "user": db.public_user(user)}


@router.post("/resend-verification")
def resend_verification(body: EmailIn):
    user = db.user_by_email(body.email.strip().lower())
    link = None
    if user and not user["verified"]:
        link = send_verification(user)
    # Same answer either way, so the endpoint can't be used to find registered emails.
    return {"message": "If that account needs verifying, a new link is on its way."} | dev({"dev_link": link})


@router.post("/login")
def login(body: LoginIn):
    user = db.user_by_email(body.email.strip().lower())
    if not user or not check_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Incorrect email or password.")
    if not user["verified"]:
        raise HTTPException(403, "Please verify your email before signing in.")
    return {"token": make_jwt(user["id"]), "user": db.public_user(user)}


@router.post("/forgot-password")
def forgot_password(body: EmailIn):
    user = db.user_by_email(body.email.strip().lower())
    link = None
    if user:
        token = issue_email_token(user["id"], "reset", hours=1)
        link = f"{FRONTEND_URL}/reset-password?token={token}"
        mailer.send(
            user["email"], "Reset your password – Plant Doctor", "Reset your password",
            "Someone asked to reset the password for this account. If it was you, use the button below. "
            "The link expires in 1 hour. If it wasn't you, you can ignore this email.",
            "Choose a new password", link,
        )
    return {"message": "If an account exists for that email, a reset link has been sent."} | dev({"dev_link": link})


@router.post("/reset-password")
def reset_password(body: ResetIn):
    validate_password(body.password)
    uid = db.use_token(_hash(body.token), "reset")
    if not uid:
        raise HTTPException(400, "This reset link is invalid or has expired.")
    # Resetting through an emailed link also proves the address, so mark it verified.
    db.update_user(uid, password_hash=hash_password(body.password), verified=1)
    return {"message": "Password updated. You can now sign in."}


@router.get("/me")
def me(user=Depends(current_user)):
    return db.public_user(user)


@router.patch("/me")
def update_me(body: ProfileIn, user=Depends(current_user)):
    fields = {}
    if body.name is not None:
        if len(body.name.strip()) < 2:
            raise HTTPException(400, "Please enter your name.")
        fields["name"] = body.name.strip()
    if body.location is not None:
        fields["location"] = body.location.strip()[:120]
    if body.detection_mode is not None:
        if body.detection_mode not in ("open", "hybrid"):
            raise HTTPException(400, "Unknown detection method.")
        fields["detection_mode"] = body.detection_mode
    if body.language is not None:
        if body.language not in ("en", "ne"):
            raise HTTPException(400, "Unsupported language.")
        fields["language"] = body.language
    db.update_user(user["id"], **fields)
    return db.public_user(db.user_by_id(user["id"]))


@router.post("/change-password")
def change_password(body: ChangePasswordIn, user=Depends(current_user)):
    if not check_password(body.current_password, user["password_hash"]):
        raise HTTPException(400, "Your current password is incorrect.")
    validate_password(body.new_password)
    db.update_user(user["id"], password_hash=hash_password(body.new_password))
    return {"message": "Password changed."}


@router.post("/delete-account")
def delete_account(body: DeleteIn, user=Depends(current_user)):
    if not check_password(body.password, user["password_hash"]):
        raise HTTPException(400, "Incorrect password.")
    db.delete_user(user["id"])
    return {"message": "Account deleted."}
