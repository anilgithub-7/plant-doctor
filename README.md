# Plant Doctor

Diagnose plant diseases from a leaf photo and get a treatment plan. Everything runs locally.

- **Backend:** FastAPI (`backend/`)
- **Frontend:** React + Vite (`frontend/`)
- **Diagnosis:** a local vision-language model (Qwen2.5-VL in Ollama). It names what it sees in its
  own words, with **no predefined disease list**.
- **Accounts:** register, email verification, login, password reset, profile.

## Requirements

| | Recommended |
|---|---|
| GPU | NVIDIA, 8 GB VRAM (runs `qwen2.5vl:7b` fully on the GPU, a few seconds per scan) |
| RAM | 16 GB |
| Software | Python 3.11+, Node.js 18+, [Ollama](https://ollama.com/download), an up-to-date NVIDIA driver |

## Setup on a new machine

Copy the project folder **without** `backend/.venv`, `training/.venv`, `frontend/node_modules`,
`training/data` and `venv` (they are rebuilt below).

### 1. AI model

Install Ollama, then:

```powershell
ollama pull qwen2.5vl:7b      # about 6 GB
ollama run qwen2.5vl:7b "hi"  # quick check that it loads
ollama ps                     # PROCESSOR should say "100% GPU"
```

### 2. Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### 3. Frontend (second terminal)

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and create an account.

## Email

With no SMTP settings the app runs in **development mode**: verification and password-reset links
are printed in the backend terminal and shown on screen. To send real email, set these before
starting the backend (Gmail needs an App Password):

```powershell
$env:SMTP_HOST="smtp.gmail.com"; $env:SMTP_USER="you@gmail.com"; $env:SMTP_PASSWORD="app-password"
```

## Settings (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `OLLAMA_MODEL` | `qwen2.5vl:7b` | Use `qwen2.5vl:3b` on a machine without a GPU (much weaker) |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Where Ollama is running |
| `CNN_THRESHOLD` | `0.85` | CNN confidence needed in the "Fast + open-ended" detection method |
| `SECRET_KEY` | auto-generated | Signs login tokens. Set it in production |
| `FRONTEND_URL` | `http://localhost:5173` | Used in email links |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | (empty) | Real email sending |

## Optional: the CNN

`training/` contains the scripts used to train a MobileNetV3 classifier on PlantVillage
(96.5% on unseen leaves). It only knows 38 fixed classes, so it is **off by default**. Each user can
turn it on under **Settings → Detection method → Fast + open-ended**. That option needs
`backend/ml/model.onnx` and `backend/ml/class_names.json`; copy them to the new machine by hand
(they are excluded from Git). See `Plant_Doctor_System_Flow.docx` for details.
