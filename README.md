# 🤖 Autonomous AI Task Worker — Finance & Operations Clerk

![Autonomous Financial Clerk](docs/banner.jpg)

[![Tests](https://img.shields.io/badge/Tests-18%2F18%20Passing-brightgreen.svg)]()
[![Architecture](https://img.shields.io/badge/Architecture-Hybrid%20LLM%20%2B%20Deterministic-blue.svg)]()
[![Database](https://img.shields.io/badge/DB-Supabase%20PostgreSQL%20%7C%20SQLite-teal.svg)]()
[![Multi-Tenant](https://img.shields.io/badge/Auth-HS256%20JWT%20%2B%20Google%20OAuth-slate.svg)]()
[![Model-Agnostic](https://img.shields.io/badge/LLM-Groq%20%7C%20Gemini%20%7C%20OpenAI%20%7C%20Claude-purple.svg)]()
[![Verification](https://img.shields.io/badge/Audit-Independent%20DB%20Verification-emerald.svg)]()

> A full-stack **Accounts Payable & Finance Operations Agent** built with **FastAPI + React/TypeScript** and backed by **Supabase PostgreSQL** (with SQLite local fallback) and **Supabase Storage**. It processes PDF, image, and JSON invoices with deterministic ERP validation, human-in-the-loop approval gates, non-blocking batch queues, UPI QR / Razorpay test settlement, and independent database outcome verification.

---

## 📌 Problem Statement & Solution

**The Enterprise Problem:**  
Accounts payable and finance teams spend countless hours manually reading incoming invoices, checking supplier records, cross-referencing purchase orders, logging entries into accounting software, and auditing duplicate submissions.

**The Solution:**  
This project implements an **Autonomous AI Task Worker** capable of taking end-goal natural language directives such as:
> *"Find the latest invoice from Zamp, extract the amount and due date, enter it into our internal system, and tell me once it is done."*

The agent extracts structured invoice data, validates vendors and PO budgets against the ERP database, enforces human approval above configurable thresholds, posts race-safe ledger entries, and independently verifies database persistence with an audit report.

---

## 📐 Architecture: Intentional Hybrid Pipeline & Park-and-Resume Queue

Rather than burning 6–9 heavy LLM tool-calling turns (~15,000+ tokens) on deterministic accounting steps, the system defaults to an **Intentional Hybrid Pipeline** (`AGENT_MODE=hybrid`, with `AGENT_MODE=react` and `Deterministic Engine` also available):

1. **Natural-Language Intent (1 Lightweight LLM Call):** `_parse_intent_llm()` extracts `intent`, `vendor_hint`, `file_hint`, and read-only `sql_query` (~150–450 tokens, without sending full tool schemas), with automatic `429` rate-limit retry/backoff.
2. **Hybrid Document Extraction (0 or 1 LLM/Vision Call):** Clean JSON and selectable-text PDFs are parsed deterministically (`pdfplumber`/`pypdf` + regex). Multi-column/unstructured PDFs, scanned PDFs, or camera images invoke LLM/Vision extraction (`RapidOCR` + Vision LLM) with transient retry.
3. **Deterministic Accounting State Machine (0 LLM Calls):** Duplicate checks, fuzzy vendor matching, PO budget enforcement, human approval gates, race-safe ledger writes, and `OutcomeVerifier` DB auditing run deterministically in Python/SQL.

### Non-Blocking Batch Queue ("Park & Resume")
- **No Head-of-Line Blocking:** Invoices `<= threshold` auto-complete and post to the ledger immediately, while `> threshold` items park as `WAITING_FOR_APPROVAL` and the worker continues through the rest of the queue.
- **Instant Lock-Free Approvals:** Approving or rejecting parked items runs independently of active LLM worker threads (`_RUN_LOCK`) and updates the UI immediately.
- **Persistent Batch History (`batch_runs`):** Batch state, token telemetry, and parked approval payloads persist in PostgreSQL/SQLite with an in-memory cache for instant loads, plus large-batch pacing (`> 15` PDFs) to avoid provider RPM limits.
- **Live FinOps Telemetry & Voice:** Includes a toggleable **Show Live Token Usage** setting (per-run, per-invoice, and batch totals) and voice command transcription (`SpeechRecognition` + Groq `whisper-large-v3-turbo`).

### Multi-Tenant Workspaces, ERP CRUD & Settlement
- **Stateless HS256 JWT + Google OAuth (`api/auth.py`):** Sign up to create an isolated organization workspace (`POST /api/auth/signup`), sign in (`POST /api/auth/login` or `POST /api/auth/google`), or enter immediately via **1-Click Demo Workspace** (`Radha Madhav Enterprises`).
- **Row-Level `org_id` Isolation & Demo Safety:** `vendors`, `purchase_orders`, `ledger`, `processed_invoices`, `approval_events`, `process_runs`, and `batch_runs` are isolated by `org_id`. **Reset Demo Database** is restricted to Demo (`org_id = 1`); real organizations preserve immutable financial audit history.
- **Self-Serve ERP CRUD (`ErpExplorer.tsx`):** Manage vendors (`active`/`suspended`/`blacklisted`), create Purchase Orders, and inspect ledger entries.
- **UPI QR & Razorpay Settlement (`PaymentModal.tsx`):** Pay posted ledger entries via live **UPI QR** (with UTR reference) or **Razorpay Checkout (Test Mode)** with HMAC-SHA256 signature verification.
- **Supabase PostgreSQL Pooling & Storage:** Uses `psycopg_pool.ConnectionPool` (`company_system/db_adapter.py`) for low-latency DB access and `tools/supabase_storage.py` for persistent private org invoice storage.

---

## 📐 ReAct Fallback & State Machine

The agent also supports a full **ReAct (Reason + Act + Observe)** execution loop with **Safety**, **Self-Healing**, and **Outcome Verification** checkpoints:

![Agent State Machine](agent_state_machine.png)

```
[User Task] ➡️ [1. Reason & Plan] ➡️ [2. Select Tool]
                       ⬆️                      ⬇️
            [6. Working Memory]     [3. Approval Gate?] (> $1,000 threshold)
                       ⬆️                /            \
            [5. Observe Result]    (Approved)      (Denied) ➡️ [Safe Halt]
                       ⬆️             ⬇️
             [Self-Healing] ⬅️ [4. Execute Tool (Files/DB)]
                       |
               [All Steps Done]
                       ⬇️
            [7. Independent Verification (DB Audit)]
                       ⬇️
            [8. Task Complete & Evidence Report]
```

---

## 📁 Repository Structure

```
autonomous-finance-clerk/
├── api/
│   ├── auth.py              # HS256 JWT & Google OAuth verification
│   └── server.py            # FastAPI backend, SSE streaming, batch queue, ERP & payment APIs
├── frontend/                # React + TypeScript + Vite + Tailwind SPA
│   ├── src/
│   │   ├── App.tsx          # 4-page workspace (Live Run, Batch Queue, Run History, ERP Explorer)
│   │   └── components/      # BatchQueuePanel, RunHistory, ErpExplorer, PaymentModal, SettingsModal, etc.
│   └── dist/                # Production build served by FastAPI
├── agent/
│   ├── core.py              # Hybrid + ReAct agent loop (LiteLLM + deterministic engine)
│   ├── memory.py            # Working memory tracking discovered facts & step history
│   ├── planner.py           # Planning & prompt decomposition
│   ├── verifier.py          # Independent outcome audit verifier
│   └── prompts.py           # System prompts enforcing safety and verification
├── tools/
│   ├── registry.py          # Central registry with JSON function schemas
│   ├── invoice_search.py    # Discovers invoices matching vendor/keywords
│   ├── invoice_reader.py    # Parses PDF/Image/JSON invoices (regex + RapidOCR + LLM/Vision)
│   ├── database.py          # Org-isolated read-only SQL queries
│   ├── duplicate_checker.py # Prevents double-processing against ledger
│   ├── ledger.py            # Writes transactions into ledger with threshold & PO guards
│   ├── approval.py          # Human-in-the-loop approval module
│   ├── verification.py      # Audits database state persistence
│   ├── supabase_storage.py  # Persistent per-org invoice storage on Supabase
│   └── report.py            # Formats Markdown audit reports
├── company_system/
│   ├── db_adapter.py        # Dual SQLite / Supabase PostgreSQL adapter + psycopg_pool
│   ├── schema.sql           # Multi-tenant ERP & audit schema
│   ├── seed_data.py         # Seed vendors, POs, and demo ledger data
│   └── setup_db.py          # DB initialization and Demo-only reset utility
├── invoices/                # Enterprise PDF & JSON sample invoices
├── tests/
│   ├── conftest.py          # Automated DB reset before every test
│   └── test_all_scenarios.py# 18 automated scenario tests
├── docs/
│   └── banner.jpg           # Project banner image
├── Dockerfile               # Multi-stage Node + Python production container
├── render.yaml              # Render deployment blueprint
├── app.py                   # Legacy Streamlit dashboard
├── main.py                  # Rich CLI application
├── config.py                # Environment configuration
├── requirements.txt         # Python dependencies
└── README.md                # System documentation
```

---

## 🚀 Quick Start (Local Development)

### 1. Clone & Install
```bash
git clone https://github.com/binitrajput/autonomous-finance-clerk.git
cd autonomous-finance-clerk

# Create virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install Python dependencies
pip install -r requirements.txt

# Build React frontend
npm --prefix frontend install
npm --prefix frontend run build
```

### 2. Configure Environment
```bash
cp .env.example .env
```
Set your LLM provider and optional cloud/payment keys in `.env`:
- **LLM (Optional — deterministic fallback works without keys):** `MODEL_NAME`, `GROQ_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`
- **Database (Optional — defaults to local SQLite):** `DATABASE_URL` (Supabase PostgreSQL connection string)
- **Auth & Storage (Optional):** `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`
- **Payments (Optional):** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`

Never commit `.env` or paste API keys into issues or logs.

---

## 💻 Running the Application

### Option A: Full-Stack Web App (FastAPI + React — Recommended)
```bash
uvicorn api.server:app --reload --port 8000
```
Open `http://localhost:8000`.

### Option B: Interactive CLI
```bash
python main.py
python main.py --task "Process the latest invoice from Acme Corp and enter it into our system."
```

### Option C: Legacy Streamlit Dashboard
```bash
streamlit run app.py
```

---

## 🧪 Automated Test Suite (18/18 Passing)

```bash
pytest tests/ -v
```

Covers happy-path approval, auto-approval under threshold, duplicate blocking, malformed invoice handling, approval denial, fuzzy vendor matching, independent DB verification, analytical queries, rate-limit retry, path-traversal protection, concurrent duplicate safety, PO budget enforcement, Hybrid Mode token tracking, non-blocking Park & Resume batch queue, and multi-tenant JWT auth + ERP CRUD.

---

## ☁️ Production Deployment (Render / Docker)

The repository includes a multi-stage [`Dockerfile`](Dockerfile) (builds `frontend/dist` with Node and serves via `uvicorn api.server:app`) and [`render.yaml`](render.yaml):

1. Connect `binitrajput/autonomous-finance-clerk` (`main` branch) on **Render** (Docker Web Service) or any container host.
2. Configure environment variables (`DATABASE_URL`, `MODEL_NAME`, `GROQ_API_KEY` or `GEMINI_API_KEY`, `JWT_SECRET`, and optional `GOOGLE_CLIENT_ID`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`).
3. Deploy — health check is exposed at `GET /api/health`.
