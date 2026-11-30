# 🤖 Autonomous AI Task Worker — Finance & Operations Clerk

[![Tests](https://img.shields.io/badge/Tests-18%2F18%20Passing-brightgreen.svg)]()
[![Architecture](https://img.shields.io/badge/Architecture-Hybrid%20LLM%20%2B%20Deterministic-blue.svg)]()
[![Multi-Tenant](https://img.shields.io/badge/Auth-HS256%20JWT%20%2B%20Org%20Isolation-slate.svg)]()
[![Model-Agnostic](https://img.shields.io/badge/LLM-Groq%20%7C%20Gemini%20%7C%20OpenAI%20%7C%20Claude-purple.svg)]()
[![Verification](https://img.shields.io/badge/Audit-Independent%20DB%20Verification-emerald.svg)]()

> A local autonomous finance workflow prototype. It uses an LLM or deterministic fallback to work with sample invoice files and a seeded SQLite company database, with approval gates and audit evidence for its demo workflows. It does not connect to accounting services or move money.

---

## 📌 Problem Statement & Solution

**The Enterprise Problem:**  
Accounts payable and finance teams spend countless hours manually reading incoming invoices, checking supplier records, cross-referencing purchase orders, logging entries into accounting software, and auditing duplicate submissions.

**The Solution:**  
This project implements an **Autonomous AI Task Worker** capable of taking end-goal natural language directives such as:
> *"Find the latest invoice from Acme Corp, extract the amount and due date, enter it into our internal system, and tell me once it is done."*

The agent selects tools to carry out the workflow, checks resulting ledger records, and produces an audit report. Sample invoices and a local SQLite database make the workflows reproducible.

---

## 📐 Architecture: Intentional Hybrid Pipeline & Park-and-Resume Queue

Rather than burning 6–9 heavy LLM tool-calling turns (~15,000+ tokens) on deterministic accounting steps, the system defaults to an **Intentional Hybrid Pipeline** (`AGENT_MODE=hybrid`, with `AGENT_MODE=react` available):

1. **Natural-Language Intent (1 Lightweight LLM Call):** `_parse_intent_llm()` extracts `intent`, `vendor_hint`, `file_hint`, and read-only `sql_query` (~150–450 tokens, without sending full tool schemas).
2. **Unstructured Document Extraction (0 or 1 LLM/Vision Call):** Clean JSON and selectable-text PDFs are parsed deterministically (`pdfplumber`/`pypdf` + regex). Only unstructured PDFs, scanned PDFs, or camera images invoke LLM/Vision extraction (`RapidOCR` + Vision LLM).
3. **Deterministic Accounting State Machine (0 LLM Calls):** Duplicate checks, fuzzy vendor matching, PO budget enforcement, human approval gates, race-safe SQLite ledger writes, and `OutcomeVerifier` DB auditing run deterministically in Python/SQL.

### Non-Blocking Batch Queue ("Park & Resume")
- **No Head-of-Line Blocking:** When processing a batch of invoices, `<= threshold` items auto-complete and post to the ledger immediately, while `> threshold` items park as `WAITING_FOR_APPROVAL` and the worker immediately continues through the rest of the queue.
- **SQLite Persistence (`batch_runs`):** Batch state, token metrics, and parked approval payloads persist in SQLite across server restarts. Users can return anytime and approve/reject parked invoices individually or via **Approve All Pending**.
- **Live FinOps Telemetry & Voice:** Includes a hideable **Show Live Token Usage** toggle in System Settings (per-run, per-invoice, and batch totals) and hybrid live char-by-char voice streaming (`SpeechRecognition` + Groq `whisper-large-v3-turbo`).

### Multi-Tenant Organization Workspaces, ERP CRUD & Plug-and-Play AI
- **Stateless HS256 JWT + Optional Google OAuth (`api/auth.py`):** Sign up to create an isolated private organization workspace (`POST /api/auth/signup`), sign in (`POST /api/auth/login` or optional Google ID token via `POST /api/auth/google`), or enter immediately via **1-Click Demo Workspace** (`Radha Madhav Enterprises`).
- **Row-Level `org_id` Isolation:** `vendors`, `purchase_orders`, `ledger`, `processed_invoices`, `approval_events`, `process_runs`, and `batch_runs` are all scoped by `org_id` with `ContextVar` propagation into background workers.
- **Self-Serve ERP CRUD (`ErpExplorer.tsx`):** Organizations can add vendors (`POST /api/erp/vendors`), toggle vendor status (`active`/`suspended`/`blacklisted`), and create Purchase Orders (`POST /api/erp/purchase-orders`).
- **Plug-and-Play Model & Pipeline Switcher (`SettingsModal.tsx`):** Switch models (`Groq`, `Gemini`, `Deterministic Engine`) and pipeline modes (`Hybrid` vs `ReAct`) at runtime.
- **Enterprise PDF Fixtures (`scripts/generate_enterprise_pdfs.py`):** Includes 18 enterprise PDFs with real vector SVG/PNG brand logos (Airtel, HCL, Lenovo, Hyundai, AWS, Dell, Infosys, Wipro, Datadog, Slack, Zoom, Zoho, Atlassian, Snowflake, Cloudflare, TCS, Raymond) across 5 invoice layouts.

### Production Scaling Roadmap (10,000+ Invoices/Day)
| Component | Current Single-Node Prototype | Production Enterprise Target |
| :--- | :--- | :--- |
| **Database** | SQLite + `_RUN_LOCK` (race-safe single node) | **PostgreSQL** with row-level `SELECT FOR UPDATE` |
| **Batch Queue** | Background worker thread + SQLite `batch_runs` | **Redis + Celery / Temporal** for horizontal worker scaling & retries |
| **Document Storage** | Local `invoices/` directory | **S3 / GCS** presigned object storage |
| **LLM Routing** | Single API key + Hybrid 1-call architecture | **Multi-provider LiteLLM Router** (Groq / Gemini / OpenAI fallback) + token-bucket rate limiter |

---

## 📐 ReAct Fallback & State Machine

The agent operates on an augmented **ReAct (Reason + Act + Observe)** execution loop with dedicated **Safety**, **Self-Healing**, and **Outcome Verification** checkpoints:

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

## 🌟 Rubric & Key Capabilities

| Evaluation Criterion | Implementation in System |
|:---|:---|
| **Tool-driven workflow** | Uses LiteLLM function calling to search and read sample invoices, query company data, check duplicates, and create ledger entries. |
| **Resilience & provenance** | Retries provider rate limits using the suggested delay, can recover from a failed vendor lookup in deterministic mode, and reports whether each run used the LLM or fallback. |
| **Offline fallback** | Runs a deterministic heuristic path when LiteLLM or a matching provider key is unavailable; the fallback supports common demo workflows. |
| **Input safeguards** | Restricts invoice reads to JSON files under the configured invoice directory, rejects malformed invoices, and uses a database uniqueness guard against duplicate ledger writes. |
| **Approval gate** | Requests approval for invoices above the configured threshold before creating a ledger entry. |
| **Approval audit trail** | Persists approved and rejected decisions with invoice, amount, context, decision source, and timestamp; blocks the action if the decision cannot be logged. |
| **Outcome checks** | Independently checks inserted ledger records and treats successful read-only invoice searches and database queries as verifiable tasks. Safe halts remain incomplete outcomes. |
| **Audit trail** | Keeps tool-step results and produces a Markdown execution report. |

---

## 📁 Repository Structure

```
autonomous-finance-clerk/
├── agent/
│   ├── core.py              # Central ReAct agent loop (LiteLLM + deterministic engine)
│   ├── memory.py            # Working memory tracking discovered facts & step history
│   ├── planner.py           # Planning & prompt decomposition
│   ├── verifier.py          # Independent outcome audit verifier
│   └── prompts.py           # System prompts enforcing safety and verification
├── tools/
│   ├── registry.py          # Central registry with JSON function schemas
│   ├── invoice_search.py    # Discovers invoices matching vendor/keywords
│   ├── invoice_reader.py    # Parses JSON/PDF invoices and validates schemas
│   ├── database.py          # Safe read-only SQL queries on company database
│   ├── duplicate_checker.py # Prevents double-processing against ledger
│   ├── ledger.py            # Writes transactions into ledger with threshold guard
│   ├── approval.py          # Human-in-the-loop approval module
│   ├── verification.py      # Audits database state persistence
│   └── report.py            # Formats Markdown audit reports
├── company_system/
│   ├── schema.sql           # SQLite schema (vendors, purchase_orders, ledger)
│   ├── seed_data.py         # Realistic seed data
│   ├── setup_db.py          # DB initialization and test reset utility
│   └── company.db           # SQLite database file
├── invoices/                # Sample test invoices
│   ├── acme_corp_INV-2024-0042.json  # Valid high-value ($4,250 - requires approval)
│   ├── globex_INV-2024-0078.json     # Valid low-value ($802.50 - auto-approves)
│   ├── initech_INV-2024-0091.json    # Valid software license renewal
│   ├── duplicate_invoice.json        # Duplicate invoice test case
│   ├── malformed_invoice.json        # Malformed missing amounts test case
│   └── fuzzy_vendor_invoice.json     # Fuzzy vendor variation test case
├── tests/
│   ├── conftest.py          # Automated DB reset before every test
│   └── test_all_scenarios.py# 8 comprehensive automated test suites
├── app.py                   # Streamlit web dashboard
├── main.py                  # Rich CLI application
├── config.py                # Environment configuration
├── requirements.txt         # Project dependencies
└── README.md                # System documentation
```

---

## 🚀 Quick Start (2 Minutes)

### 1. Clone & Install
```bash
git clone https://github.com/binitrajput/autonomous-finance-clerk.git
cd autonomous-finance-clerk

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Configure Environment (Optional)
```bash
cp .env.example .env
# Set MODEL_NAME and the matching provider key in .env.
# Example for Groq-hosted GPT-OSS:
# MODEL_NAME=openai/gpt-oss-120b
# GROQ_API_KEY=your_groq_api_key
# Without a supported key, the agent uses its deterministic fallback.
```

The selected model and key must belong to the same provider. Supported key variables are `GROQ_API_KEY`, `GEMINI_API_KEY` (or `GOOGLE_API_KEY`), `OPENAI_API_KEY`, and `ANTHROPIC_API_KEY`. Never commit `.env` or paste a key into an issue or terminal transcript.

---

## 💻 Running the Applications

### Option A: Interactive CLI
```bash
python main.py
```
Or pass a prompt directly:
```bash
python main.py --task "Process the latest invoice from Acme Corp and enter it into our system."
```
List the available sample invoices:
```bash
python main.py --task "List the available invoices"
```

### Option B: Streamlit Web Dashboard
```bash
streamlit run app.py
```
Features:
- PDF invoice upload with labeled-field extraction and review flags for missing/scanned content
- Real-time step-by-step agent execution trace
- Persistent run history with decision, status, and audit report
- High-value approval control for the next task (off by default; enabling it preapproves high-value requests in that task)
- Live ERP Database explorer (`ledger`, `vendors`, `purchase_orders`)
- 1-Click test scenario launcher

### Case Study PDF Fixtures

The `invoices/demo_*.pdf` files are fictional, selectable-text invoices generated by `python scripts/create_demo_invoices.py`. They cover a happy path, a PO overrun, a missing PO reference, and a duplicate invoice number. Upload one from **Invoice Intake** or ask the agent to process its filename. The current extractor is intentionally deterministic and label-based; scanned PDFs are flagged for review because OCR is outside this first version.

The case-study output is an invoice decision and its evidence. A successful run records an invoice as pending in the demo ledger; it does not send or execute a payment.

---

## 🧪 Automated Test Suite (18/18 Passing)

Run the test suite:
```bash
pytest tests/ -v
```

### Test Coverage Breakdown:
1. `test_1_happy_path_with_approval`: Processes the $4,250 sample invoice after an approval callback and verifies the ledger record.
2. `test_2_auto_approval_under_threshold`: Processes the $802.50 sample invoice without requesting approval.
3. `test_3_duplicate_detection_blocked`: Stops on a duplicate and confirms the ledger is unchanged.
4. `test_4_malformed_invoice_handled_safely`: Stops on a malformed invoice and confirms the ledger is unchanged.
5. `test_5_user_denies_approval`: Stops when approval is denied and confirms no ledger record is written.
6. `test_6_fuzzy_vendor_matching`: Matches *"Acme Corporation"* to the seeded *"Acme Corp"* vendor.
7. `test_7_outcome_verification_catches_discrepancy`: Confirms the verifier rejects a missing ledger record.
8. `test_8_generalization_analytical_query`: Answers a read-only ledger query.
9. `test_9_invoice_listing_is_a_verified_read_only_task`: Lists sample invoices and verifies the search result without requiring a ledger write.
10. `test_10_processing_task_is_not_verified_by_invoice_search_alone`: Prevents a successful file search from falsely verifying an incomplete ledger workflow.
11. `test_11_rate_limit_retry_honors_provider_wait_time`: Retries a simulated provider rate limit after the suggested delay.
12. `test_12_run_reports_when_llm_made_the_decisions`: Confirms run evidence distinguishes actual LLM decisions from fallback decisions.
13. `test_13_invoice_reader_blocks_paths_outside_invoice_directory`: Confirms the invoice reader rejects traversal outside the invoice directory.
14. `test_14_simultaneous_duplicate_inserts_create_one_ledger_row`: Confirms concurrent duplicate requests create only one ledger entry.
15. `test_15_ledger_write_enforces_amount_vendor_and_purchase_order_rules`: Rejects nonpositive amounts, inactive vendors, mismatched or invalid purchase orders, and PO budget overruns before writing.
16. `test_16_hybrid_mode_uses_single_intent_call_and_tracks_tokens`: Verifies Hybrid Mode makes 1 lightweight LLM call and tracks prompt/completion/total tokens.
17. `test_17_batch_queue_non_blocking_park_and_resume`: Verifies the non-blocking batch queue parks `> threshold` invoices while completing `<= threshold` items, then posts parked items on approval.
18. `test_18_multi_tenant_jwt_auth_and_erp_crud`: Verifies JWT organization signup, empty isolated ERP workspace, vendor/PO creation, and vendor status toggling.

Tests force deterministic mode and reset the local SQLite database to its seed state before each scenario. They do not exercise live provider/API behavior.

---

## 🌐 Live Cloud Deployment

Deploy in 1-click on [Streamlit Community Cloud](https://share.streamlit.io):
1. Connect your GitHub repository: `binitrajput/autonomous-finance-clerk`
2. Set Main file path: `app.py`
3. Add the model and matching provider key in **App settings → Secrets**, for example:
   ```toml
   MODEL_NAME = "openai/gpt-oss-120b"
   GROQ_API_KEY = "your_groq_api_key_here"
   ```
4. Click **Deploy**. The application uses seeded demo data in a local SQLite database; it is a prototype and does not provide durable production storage or connect to payment systems.
