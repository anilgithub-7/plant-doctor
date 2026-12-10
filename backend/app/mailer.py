"""Sends email via SMTP, or prints it to the console in development (no SMTP configured)."""
import smtplib
from email.message import EmailMessage

from .config import DEV_MODE, SMTP_FROM, SMTP_HOST, SMTP_PASSWORD, SMTP_PORT, SMTP_USER

TEMPLATE = """\
<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px;color:#1d2a22">
  <p style="font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#1f5d3a;margin:0 0 24px">Plant Doctor</p>
  <h1 style="font-size:24px;font-weight:600;margin:0 0 16px">{heading}</h1>
  <p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#3b4a40">{body}</p>
  <p style="margin:28px 0">
    <a href="{link}" style="background:#1f5d3a;color:#fff;padding:12px 22px;border-radius:6px;
       text-decoration:none;font-family:Arial,sans-serif;font-weight:600;font-size:14px">{button}</a>
  </p>
  <p style="font-family:Arial,sans-serif;font-size:12px;color:#7a857d">If the button doesn't work, paste this link into your browser:<br>{link}</p>
</div>"""


def send(to: str, subject: str, heading: str, body: str, button: str, link: str):
    if DEV_MODE:
        print(f"\n[email to {to}] {subject}\n  {link}\n", flush=True)
        return
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = subject, SMTP_FROM, to
    msg.set_content(f"{heading}\n\n{body}\n\n{link}")
    msg.add_alternative(TEMPLATE.format(heading=heading, body=body, button=button, link=link), subtype="html")
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=20) as s:
        s.starttls()
        if SMTP_USER:
            s.login(SMTP_USER, SMTP_PASSWORD)
        s.send_message(msg)
