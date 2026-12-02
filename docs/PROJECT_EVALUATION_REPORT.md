# AUTONOMOUS FINANCE CLERK: MULTI-TENANT HYBRID AI ACCOUNTS PAYABLE & FINANCE OPERATIONS PLATFORM

## ACADEMIC PROJECT EVALUATION REPORT

Submitted in partial fulfillment of the requirements for the evaluation of the B.Tech. Project in

**Industrial Internet of Things (IIoT)**  
**Department of Electronics and Communication Engineering**

---

**Submitted By:**

| S. No. | Student Name | Roll Number | Branch / Specialization |
|:---:|:---|:---:|:---|
| 1 | **Binit Rajput** | `123109039` | Industrial Internet of Things |
| 2 | **Harsh** | `123109014` | Industrial Internet of Things |

**Under the Supervision of:**  
**Prof. Rajoo Pandey**  
Professor, Department of Electronics and Communication Engineering

**Department of Electronics and Communication Engineering**  
**National Institute of Technology Kurukshetra**  
**Kurukshetra – 136119, Haryana, India**  
**December 2026**

---

## CANDIDATE DECLARATION

We hereby declare that the project work entitled **"Autonomous Finance Clerk: Multi-Tenant Hybrid AI Accounts Payable & Finance Operations Platform"**, submitted to the **Department of Electronics and Communication Engineering**, **National Institute of Technology Kurukshetra (136119)** in partial fulfillment of the academic project evaluation in **Industrial Internet of Things**, is an authentic record of our own original design, software engineering, and empirical evaluation carried out under the supervision of **Prof. Rajoo Pandey**.

All architectural specifications, database schemas, API contracts, security analyses, and test verification metrics presented in this evaluation report are strictly grounded in the implemented codebase and verified executions performed in the project workspace. The matter embodied in this report has not been submitted elsewhere for the award of any other degree or diploma.

<br/>

| Student Signature | Student Signature |
|:---|:---|
| **Binit Rajput** | **Harsh** |
| Roll No.: `123109039` | Roll No.: `123109014` |
| Industrial Internet of Things | Industrial Internet of Things |
| Dept. of ECE, NIT Kurukshetra | Dept. of ECE, NIT Kurukshetra |

**Date:** December 2026  
**Place:** NIT Kurukshetra, Haryana – 136119

**Certified By:**  
**Prof. Rajoo Pandey**  
Project Supervisor  
Department of Electronics and Communication Engineering  
National Institute of Technology Kurukshetra

---

## ACKNOWLEDGEMENT

We express our deepest sense of gratitude and sincere regards to our supervisor, **Prof. Rajoo Pandey**, Professor, Department of Electronics and Communication Engineering, National Institute of Technology Kurukshetra, for his invaluable academic guidance, critical architectural feedback, and continuous encouragement throughout the conceptualization, implementation, and evaluation of this project. His emphasis on deterministic reliability, verifiable state transitions, and rigorous system security shaped the core hybrid engineering philosophy of this platform.

We extend our sincere thanks to the faculty and staff of the **Department of Electronics and Communication Engineering** and the **Industrial Internet of Things (IIoT)** program at NIT Kurukshetra for providing the academic foundation and computational environment necessary to build and test this full-stack system.

We also acknowledge the open-source communities behind FastAPI, React, TypeScript, Vite, Tailwind CSS, LiteLLM, PyMuPDF, pdfplumber, RapidOCR, Psycopg, and Pytest, whose foundational tools enabled the construction of a reproducible, model-agnostic, and cloud-ready Accounts Payable automation platform. Finally, we thank our peers and families for their constant support during development and testing.

**Binit Rajput (`123109039`)**  
**Harsh (`123109014`)**

---

## ABSTRACT

Enterprise Accounts Payable (AP) workflows remain heavily burdened by manual document ingestion, repetitive supplier verification, Purchase Order (PO) reconciliation, duplicate submission checks, and fragmented payment settlement. While naive Large Language Model (LLM) agents offer natural-language flexibility, pure multi-turn ReAct tool-calling architectures suffer from high token overhead, non-deterministic policy enforcement, latency spikes under provider rate limits, and head-of-line blocking during human approval pauses.

This project presents the **Autonomous Finance Clerk**, a full-stack, multi-tenant Accounts Payable and Finance Operations platform implemented using **FastAPI** (`api/server.py`, 2,131 lines), **React 19 + TypeScript + Tailwind CSS** (`frontend/src/`, 7,145 lines across 23 files), and a dual-backend persistence layer supporting **Supabase PostgreSQL** and local **SQLite** (`company_system/db_adapter.py`). Rather than relying on unconstrained multi-turn LLM reasoning, the system introduces an **Intentional Hybrid Pipeline** (`AGENT_MODE=hybrid` in `agent/core.py`): a single lightweight LLM intent-extraction call (`_parse_intent_llm`, capped at `max_tokens=180` without full tool schemas) routes requests into a deterministic Python/SQL accounting state machine with an automatic offline deterministic engine and a configurable ReAct fallback (`AGENT_MODE=react`).

For multimodal document understanding, `tools/invoice_reader.py` combines structured JSON parsing, selectable-text PDF extraction (`pdfplumber` and `pypdf`) with domain-tailored regular expressions, multimodal Vision LLM rendering (`pymupdf` at 150 DPI), and local `RapidOCR` (`rapidocr-onnxruntime`) fallback. Every write to the accounting ledger (`tools/ledger.py`) passes boundary validation using fixed-point `Decimal` arithmetic, TTL-bounded human approval tokens (`tools/approval.py`), SQLite `BEGIN IMMEDIATE` / transactional locking, vendor status checks, PO ownership and remaining-budget enforcement, and a composite unique index (`idx_ledger_vendor_invoice_unique`) preventing concurrent duplicate postings. Post-write correctness is independently audited by `OutcomeVerifier` (`agent/verifier.py`) before generating structured Markdown audit evidence (`tools/report.py`).

To support high-volume AP throughput, the backend implements a **Non-Blocking "Park & Resume" Batch Queue** (`_execute_batch_worker` and `_resolve_batch_item_decision`), allowing invoices at or below the configurable approval threshold (default `$1,000.00`) to auto-post immediately while parking higher-value items in `WAITING_FOR_APPROVAL` and releasing `_RUN_LOCK` so human approvals run lock-free. Multi-tenant workspace isolation is enforced via stateless **HS256 JWT** cookies (`api/auth.py`), **PBKDF2-HMAC-SHA256** password hashing (120,000 iterations), **Google Identity Services** ID-token verification, row-level `org_id` scoping via Python `ContextVar`, path-traversal guards, private per-organization **Supabase Storage** (`tools/supabase_storage.py`), and dual-rail vendor settlement supporting live **UPI QR** codes and per-organization **Razorpay Checkout** with **HMAC-SHA256** cryptographic verification. Automated verification using `pytest` confirms **18/18 scenario tests passing** (`34.54s` in SQLite mode), validating safety, concurrency, hybrid token telemetry, batch parking, and tenant isolation.

---

## TABLE OF CONTENTS

| Section | Title | Approx. Page |
|:---|:---|:---:|
| — | **Title Page** | i |
| — | **Candidate Declaration** | ii |
| — | **Acknowledgement** | iii |
| — | **Abstract** | iv |
| — | **Table of Contents** | v |
| — | **List of Tables** | vi |
| — | **List of Figures** | vii |
| **Chapter 1** | **Introduction & Problem Formulation** | 1 |
| 1.1 | Background & Enterprise Accounts Payable Challenges | 1 |
| 1.2 | Relevance to Industrial Internet of Things (IIoT) & Enterprise Automation | 1 |
| 1.3 | Critique of Pure-LLM Agents vs. Deterministic Accounting Controls | 2 |
| 1.4 | Project Objectives & Design Philosophy | 2 |
| 1.5 | Scope & Quantitative Codebase Overview | 3 |
| **Chapter 2** | **System Architecture & Technology Stack** | 4 |
| 2.1 | Full-Stack Layered Architecture | 4 |
| 2.2 | Repository Organization & Module Inventory | 5 |
| 2.3 | Technology Stack Analysis | 6 |
| 2.4 | Runtime Configuration Parameters (`config.py`) | 7 |
| **Chapter 3** | **Agentic Execution Core & Multimodal Extraction Pipeline** | 8 |
| 3.1 | Dual-Mode Execution: Intentional Hybrid, ReAct, and Deterministic Fallback | 8 |
| 3.2 | Agent State Machine & Early-Halt Safety Transitions | 9 |
| 3.3 | Lightweight Intent Extraction & Rate-Limit Resilience | 10 |
| 3.4 | Seven-Tool Registry & Function Schema Contracts | 10 |
| 3.5 | Multimodal Invoice Extraction (`tools/invoice_reader.py`) | 11 |
| 3.6 | Working Memory, Outcome Verification & Audit Reporting | 12 |
| **Chapter 4** | **Database Schema, Dual-Backend Adapter & Ledger Integrity** | 13 |
| 4.1 | Multi-Tenant Entity-Relationship Design | 13 |
| 4.2 | Schema Constraints, Composite Uniqueness & Seed Dataset | 14 |
| 4.3 | Unified SQLite & Supabase PostgreSQL Adapter (`db_adapter.py`) | 15 |
| 4.4 | Race-Safe Ledger Posting & Purchase Order Budget Enforcement | 16 |
| **Chapter 5** | **FastAPI Backend, SSE Streaming & Park-and-Resume Batch Queue** | 17 |
| 5.1 | Complete REST & SSE API Specification | 17 |
| 5.2 | Live Run Execution & Server-Sent Events (SSE) Synchronization | 19 |
| 5.3 | Non-Blocking "Park & Resume" Batch Queue Engineering | 19 |
| 5.4 | Voice Command Transcription Pipeline (Groq / OpenAI Whisper) | 21 |
| **Chapter 6** | **Frontend Single-Page Application & Settlement Workflows** | 22 |
| 6.1 | React 19 + TypeScript + Tailwind CSS Component Architecture | 22 |
| 6.2 | Four-Tab Workspace & UX Telemetry Features | 22 |
| 6.3 | Dual-Rail Vendor Settlement: UPI QR & Razorpay Checkout | 23 |
| **Chapter 7** | **Security Analysis & Multi-Tenant Isolation** | 24 |
| 7.1 | Stateless HS256 JWT & PBKDF2-HMAC-SHA256 Authentication | 24 |
| 7.2 | Google Identity Services OAuth 2.0 Verification | 24 |
| 7.3 | Per-Organization Razorpay Keys & HMAC-SHA256 Signature Verification | 25 |
| 7.4 | Row-Level `org_id`, Filesystem & Supabase Storage Isolation | 25 |
| 7.5 | Threat Model & Code-Audited Hardening Observations | 26 |
| **Chapter 8** | **Deployment Architecture (Render & Supabase) and Verification Results** | 28 |
| 8.1 | Multi-Stage Docker Build & Render Deployment Blueprint | 28 |
| 8.2 | Supabase PostgreSQL Connection Pooling & Object Storage Integration | 28 |
| 8.3 | Automated Test Suite Architecture (`tests/conftest.py` & `test_all_scenarios.py`) | 29 |
| 8.4 | Observed Verification Results & Test Scope Analysis | 30 |
| **Chapter 9** | **Conclusion & Future Scope** | 32 |
| 9.1 | Project Summary & Key Technical Contributions | 32 |
| 9.2 | Alignment with Industrial IoT & Cyber-Physical Enterprise Systems | 32 |
| 9.3 | Limitations & Roadmap for Future Enhancements | 33 |

---

## LIST OF TABLES

| Table No. | Title | Section |
|:---:|:---|:---:|
| **Table 1.1** | Quantitative Summary of the Implemented Workspace Codebase | 1.5 |
| **Table 2.1** | Complete Backend, Agent, Tool, Test, and Infrastructure Module Inventory | 2.2 |
| **Table 2.2** | Frontend React/TypeScript Component Inventory (`frontend/src/`) | 2.2 |
| **Table 2.3** | Core Technology Stack & Verified Package Dependencies | 2.3 |
| **Table 2.4** | Environment & Runtime Configuration Variables (`config.py` & `.env`) | 2.4 |
| **Table 3.1** | Registered Agent Tools (`tools/registry.py`) and Execution Contracts | 3.4 |
| **Table 3.2** | Invoice Extraction Pathways & Normalization Rules (`tools/invoice_reader.py`) | 3.5 |
| **Table 4.1** | Relational Schema Summary, Constraints, and Unique Indexes | 4.2 |
| **Table 4.2** | SQLite-to-PostgreSQL Translation Rules in `company_system/db_adapter.py` | 4.3 |
| **Table 5.1** | Health & Multi-Tenant Authentication Endpoints (`api/server.py`) | 5.1 |
| **Table 5.2** | Invoice Management & Storage Endpoints (`api/server.py`) | 5.1 |
| **Table 5.3** | Live Run SSE, Approval & Audio Endpoints (`api/server.py`) | 5.1 |
| **Table 5.4** | Non-Blocking Batch Queue Endpoints (`api/server.py`) | 5.1 |
| **Table 5.5** | ERP CRUD & Payment Settlement Endpoints (`api/server.py`) | 5.1 |
| **Table 7.1** | Cryptographic & Tenant Isolation Security Controls Matrix | 7.5 |
| **Table 7.2** | Code-Audited Hardening Observations & Remediation Priorities | 7.5 |
| **Table 8.1** | Automated Test Execution Results (`pytest tests/ -v`, 18/18 Passing) | 8.4 |

---

## LIST OF FIGURES

| Figure No. | Title | Section |
|:---:|:---|:---:|
| **Figure 2.1** | Full-Stack Multi-Tenant System Architecture Diagram | 2.1 |
| **Figure 3.1** | Agent Execution State Machine & Safety Halt Transitions | 3.2 |
| **Figure 3.2** | Multimodal Invoice Extraction & Validation Pipeline | 3.5 |
| **Figure 4.1** | Multi-Tenant ERP & Audit Database Entity-Relationship Diagram | 4.1 |
| **Figure 5.1** | Non-Blocking "Park & Resume" Batch Queue Sequence Diagram | 5.3 |
| **Figure 6.1** | Dual-Rail Settlement Flow (UPI QR & Razorpay HMAC Verification) | 6.3 |
| **Figure 8.1** | Render Container Runtime & Supabase Cloud Deployment Topology | 8.2 |

---

## CHAPTER 1: INTRODUCTION & PROBLEM FORMULATION

### 1.1 Background & Enterprise Accounts Payable Challenges

Accounts Payable (AP) operations represent one of the highest-friction financial workflows in mid-sized and enterprise organizations. Every incoming supplier invoice—whether transmitted as a structured Electronic Data Interchange (EDI)/JSON payload, a digitally generated PDF, a scanned multi-page document, or a mobile camera capture—requires a strict sequence of verification steps before disbursement can occur:

1. **Document Ingestion & Field Extraction:** Accurately parsing `invoice_number`, `vendor_name`, `vendor_tax_id`, `invoice_date`, `due_date`, `po_number`, currency, tax, and line-item totals across heterogeneous vendor layouts.
2. **Duplicate Invoice Prevention:** Cross-checking both historical processed records and active accounting ledgers to ensure an invoice is never posted or paid twice, even under concurrent submissions or casing variations (`INV-2024-0035` vs. `inv-2024-0035`).
3. **Vendor & Purchase Order (PO) Reconciliation:** Matching irregular supplier names (e.g., `"Acme Corporation"` versus `"Acme Corp"`) against approved ERP master records, enforcing vendor active status (`active` vs. `suspended`/`blacklisted`), validating PO ownership, and verifying remaining approved PO budget against cumulative non-rejected commitments.
4. **Policy-Based Human-in-the-Loop Governance:** Routing low-risk, in-budget transactions below an organizational monetary threshold (e.g., `$1,000.00`) for rapid straight-through processing while requiring explicit auditable human authorization for high-value invoices.
5. **Auditability & Payment Settlement:** Persisting immutable approval trails, verifying database persistence independently of agent claims, and executing verifiable vendor disbursements via domestic rails (such as India's Unified Payments Interface, UPI) or payment gateways (such as Razorpay).

In manual AP departments, processing a single invoice typically takes several minutes of cross-tab switching and spreadsheet reconciliation, creating bottlenecks, human transcription errors, and exposure to duplicate-payment fraud.

### 1.2 Relevance to Industrial Internet of Things (IIoT) & Enterprise Automation

Within the **Industrial Internet of Things (IIoT)** domain, modern smart manufacturing plants, logistics fleets, and automated warehouses generate continuous machine-triggered procurement events—ranging from automated raw-material reorders and spare-part replenishment to predictive maintenance vendor dispatches and fleet telemetry billing. While IIoT sensor networks and Manufacturing Execution Systems (MES) automate physical supply-chain execution, the downstream financial settlement layer often remains a manual bottleneck.

An autonomous finance operations worker bridges the cyber-physical gap between automated industrial procurement (Purchase Orders initiated by inventory or maintenance thresholds) and Enterprise Resource Planning (ERP) financial ledgers. By combining deterministic policy enforcement, real-time streaming telemetry (`Server-Sent Events`), non-blocking batch queues, and cryptographic payment verification, the **Autonomous Finance Clerk** exemplifies how IIoT architectural principles—event-driven state machines, decoupled worker queues, strict edge/tenant sandboxing, and closed-loop verification—apply directly to mission-critical enterprise operations.

### 1.3 Critique of Pure-LLM Agents vs. Deterministic Accounting Controls

Early agentic AI prototypes commonly adopt an unconstrained **ReAct (Reason + Act + Observe)** loop in which an LLM receives full JSON tool schemas on every turn and autonomously decides every step from file search through database insertion. In production financial systems, pure multi-turn LLM tool-calling exhibits four severe engineering drawbacks:

1. **Excessive Token Cost & Rate-Limit Vulnerability:** Sending 7+ verbose JSON function schemas and accumulated conversation history across 6–9 sequential turns routinely consumes **15,000+ tokens per invoice**, rapidly exhausting free/tiered provider Requests-Per-Minute (RPM) and Tokens-Per-Minute (TPM) quotas on platforms such as Groq or Gemini.
2. **Non-Deterministic Policy Bypass Risk:** Relying solely on system-prompt instructions to prevent an LLM from bypassing an approval gate, writing negative amounts, or misreading SQL column names (e.g., querying `vendors.vendor_id` instead of `vendors.id`) introduces unacceptable financial risk.
3. **Latency & Head-of-Line Blocking:** Blocking an entire batch queue while awaiting human sign-off on one high-value invoice stalls all downstream low-value invoices behind it.
4. **Absence of Closed-Loop Persistence Verification:** An LLM generating a confident natural-language summary does not guarantee that a SQL `INSERT` actually committed or matched the extracted invoice values.

### 1.4 Project Objectives & Design Philosophy

To overcome these limitations, the **Autonomous Finance Clerk** was architected around five core engineering objectives:

- **Intentional Hybrid Intelligence:** Replace 6–9 expensive tool-calling turns with **1 lightweight LLM intent call** (`_parse_intent_llm`) in `AGENT_MODE=hybrid`, paired with a deterministic Python/SQL AP state machine, while retaining full `AGENT_MODE=react` support and an offline deterministic fallback engine that operates without any external LLM API keys.
- **Boundary-Enforced Deterministic Guardrails:** Enforce all financial invariants—input schema validation, `Decimal` positivity, TTL-scoped single-use human approval tokens, SQLite `BEGIN IMMEDIATE` write reservations, composite `(org_id, vendor_id, UPPER(invoice_number))` uniqueness, vendor status checks, and PO remaining-balance checks—inside the database and tool boundaries rather than relying on prompt compliance.
- **Independent Outcome Verification:** Audit every physical database write via `OutcomeVerifier` (`agent/verifier.py`) before declaring `COMPLETED`, and explicitly distinguish safe halts (`DUPLICATE_BLOCKED`, `MALFORMED_BLOCKED`, `APPROVAL_REJECTED`, `REVIEW_REQUIRED`, `ACCESS_BLOCKED`) from successful execution.
- **Non-Blocking "Park & Resume" Batch Throughput:** Process heterogeneous invoice batches asynchronously, auto-completing compliant sub-threshold invoices while parking high-value items in `WAITING_FOR_APPROVAL` and allowing lock-free human resolution independent of active worker threads.
- **Multi-Tenant Cloud Readiness:** Support isolated organizational workspaces (`org_id`) across both local SQLite and cloud Supabase PostgreSQL + Supabase Storage, authenticated via stateless HS256 JWTs and Google OAuth, with dual-rail UPI QR and Razorpay HMAC-SHA256 settlement.

### 1.5 Scope & Quantitative Codebase Overview

The implemented repository in `/Users/Binit/Desktop/Projects/autonomous-finance-clerk` encompasses a complete backend API, autonomous agent engine, tool suite, dual database layer, React/TypeScript single-page application, sample enterprise PDF/JSON fixtures, container deployment manifests, and automated scenario test suite. Table 1.1 summarizes the verified codebase footprint measured directly in the workspace.

**Table 1.1: Quantitative Summary of the Implemented Workspace Codebase**

| Subsystem / Directory | File Count | Line Count | Primary Languages / Formats |
|:---|:---:|:---:|:---|
| **API & Authentication (`api/`)** | 3 | 2,234 | Python 3.12 (`FastAPI`, `Pydantic`, `hmac`/`hashlib`) |
| **Agent Core (`agent/`)** | 5 | 1,002 | Python 3.12 (`LiteLLM`, `WorkingMemory`, `OutcomeVerifier`) |
| **Execution Tools (`tools/`)** | 11 | 1,573 | Python 3.12 (`pdfplumber`, `pypdf`, `pymupdf`, `RapidOCR`, `httpx`) |
| **Database & Seeding (`company_system/`)** | 4 + 1 SQL | 497 + 106 SQL | Python 3.12 (`sqlite3`, `psycopg`) & SQL DDL |
| **Entrypoints & Config (`config.py`, `main.py`, `app.py`)** | 3 | 477 | Python 3.12 (`Rich` CLI, legacy `Streamlit`, `dotenv`) |
| **Automated Tests (`tests/`)** | 3 | 487 | Python 3.12 (`pytest`, `TestClient`, `ThreadPoolExecutor`) |
| **Fixture Generators (`scripts/`)** | 3 | 787 | Python 3.12 (`pymupdf` vector PDF & SVG logo rendering) |
| **Frontend SPA (`frontend/src/`)** | 23 | 7,145 | TypeScript, React 19, Tailwind CSS v4, Lucide, QRCode |
| **Container & Cloud Manifests (`Dockerfile`, `render.yaml`, `requirements.txt`)** | 3 | 51 | Docker multi-stage, YAML, pip requirements |
| **Total Verified Source Files** | **59** | **14,359** | **32 Python (7,057 lines), 23 TS/TSX (7,145 lines), SQL/Infra** |

---

## CHAPTER 2: SYSTEM ARCHITECTURE & TECHNOLOGY STACK

### 2.1 Full-Stack Layered Architecture

The Autonomous Finance Clerk follows a modular, layered client-server architecture built for single-URL containerized deployment (`Dockerfile`) as well as decoupled local Vite development (`frontend/vite.config.ts` proxying `/api` to `http://127.0.0.1:8000`). As illustrated in **Figure 2.1**, the platform separates presentation, API orchestration, agentic reasoning, deterministic tool boundaries, persistence, and external cloud integrations.

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 19 + TypeScript + Vite + Tailwind v4)"]
        UI_Login["LoginView & AuthModal"]
        UI_Live["Live Run Workspace (CommandBar, Pipeline, DecisionPanel, Trace, Preview)"]
        UI_Batch["BatchQueuePanel (Park & Resume)"]
        UI_Hist["RunHistory & AuditReportView"]
        UI_ERP["ErpExplorer & PaymentModal (UPI QR / Razorpay)"]
        UI_Set["SettingsModal"]
    end

    subgraph Backend["FastAPI Application (api/server.py + api/auth.py)"]
        Auth["HS256 JWT / PBKDF2 / Google OAuth Context"]
        SSE["Live Run Worker & SSE Stream (/api/runs/id/stream)"]
        BatchW["Park & Resume Batch Worker (_BATCH_LOCK / _RUN_LOCK)"]
        ERP_API["Org-Isolated ERP CRUD & Razorpay HMAC API"]
        Audio_API["Whisper Transcription (/api/audio/transcribe)"]
        SPA["Static SPA Serving (frontend/dist)"]
    end

    subgraph Agent["Autonomous Agent Layer (agent/)"]
        Core["AutonomousAgent (Hybrid / ReAct / Deterministic Fallback)"]
        Mem["WorkingMemory & StepRecord"]
        Ver["OutcomeVerifier"]
        Prompts["SYSTEM_PROMPT"]
    end

    subgraph Tools["Registered Tool Boundary (tools/)"]
        T_Search["search_invoices"]
        T_Read["read_invoice (JSON / pdfplumber / pypdf / PyMuPDF / RapidOCR / Vision)"]
        T_Dup["check_duplicate"]
        T_DB["query_database (ContextVar org_id + SELECT guard)"]
        T_App["request_user_approval (TTL Grant + Audit Log)"]
        T_Led["insert_ledger_entry (Decimal + PO Budget + BEGIN IMMEDIATE)"]
        T_Ver["verify_ledger_entry & generate_report"]
    end

    subgraph Data["Persistence & Cloud Infrastructure"]
        Adapter["company_system/db_adapter.py (SQLite / Psycopg Pool)"]
        SQLite[("Local SQLite (company.db)")]
        SupaDB[("Supabase PostgreSQL")]
        SupaStore[("Supabase Storage Bucket (org_N/)")]
    end

    subgraph Ext["External Providers"]
        LLM["LiteLLM (Groq / Gemini / OpenAI / Anthropic)"]
        GAuth["Google OAuth2 TokenInfo"]
        Rzp["Razorpay Checkout & /v1/orders"]
        Whisper["Groq / OpenAI Whisper API"]
    end

    Client -->|"REST JSON / FormData / EventSource SSE"| Backend
    Backend --> Auth
    Auth --> GAuth
    SSE --> Core
    BatchW --> Core
    Core --> Mem
    Core --> Ver
    Core --> Prompts
    Core -->|"execute_tool()"| Tools
    Core -->|"LiteLLM completion"| LLM
    T_Read -->|"Vision / Structured LLM"| LLM
    Tools --> Adapter
    ERP_API --> Adapter
    Adapter --> SQLite
    Adapter --> SupaDB
    T_Search --> SupaStore
    T_Read --> SupaStore
    ERP_API --> Rzp
    Audio_API --> Whisper
```
**Figure 2.1: Full-Stack Multi-Tenant System Architecture Diagram**

### 2.2 Repository Organization & Module Inventory

Tables 2.1 and 2.2 catalog every module across the backend, agent core, tools, database layer, testing infrastructure, and React frontend, preserving exact paths and measured line counts from the workspace.

**Table 2.1: Complete Backend, Agent, Tool, Test, and Infrastructure Module Inventory**

| File Path | Lines | Architectural Role & Core Responsibilities |
|:---|---:|:---|
| `config.py` | 22 | Loads `.env` via `python-dotenv`; defines `MODEL_NAME`, `AGENT_MODE`, `MAX_STEPS`, `APPROVAL_THRESHOLD`, `MAX_RETRIES`, `LLM_TIMEOUT_SECONDS`, `DB_PATH`, `INVOICE_DIR`. |
| `api/auth.py` | 102 | Zero-dependency HS256 JWT creation/verification (`create_jwt`, `decode_jwt`), PBKDF2-HMAC-SHA256 hashing (`120,000` iterations), Google ID token verification via `httpx`. |
| `api/server.py` | 2,131 | FastAPI backend: 35 API endpoints, SSE live streaming, Park & Resume batch worker, `batch_runs` DB persistence, ERP CRUD, Whisper audio proxy, Razorpay & UPI payout APIs, SPA serving. |
| `agent/core.py` | 746 | `AutonomousAgent`: Hybrid 1-call intent parser (`_parse_intent_llm`), ReAct LLM tool-calling loop (`_llm_step`), deterministic workflow engine (`_heuristic_step`), retry/backoff, token accounting. |
| `agent/memory.py` | 85 | `StepRecord` and `WorkingMemory`: step trace, automatic fact extraction (`invoice_number`, `vendor_id`, `total_amount`, `po_number`, `ledger_entry_id`), error log. |
| `agent/prompts.py` | 42 | `SYSTEM_PROMPT`: enforces human approval above `$1,000`, self-healing vendor lookup, duplicate halting, exact DB schema columns, and mandatory post-insert verification. |
| `agent/verifier.py` | 129 | `OutcomeVerifier`: independent `audit_ledger_entry()` DB query and `verify_execution()` ensuring write tasks created verified rows and safe halts do not falsely pass. |
| `tools/registry.py` | 221 | Central `TOOL_FUNCTIONS` map, OpenAI/LiteLLM-compatible `TOOL_SCHEMAS`, and type/exception-safe `execute_tool()` dispatcher. |
| `tools/invoice_search.py` | 117 | Org-aware invoice file discovery with Supabase sync (`sync_org_invoices_to_local`), exact filename matching, JSON/PDF metadata peeking, and descending date sort. |
| `tools/invoice_reader.py` | 480 | Path-sandboxed parser supporting JSON, selectable-text PDF (`pdfplumber`/`pypdf` + regex), multimodal Vision OCR (`pymupdf` 150 DPI), local `RapidOCR`, and field normalization. |
| `tools/database.py` | 71 | `ContextVar` `CURRENT_ORG_ID` isolation (`get_current_org_id`, `set_current_org_id`), connection factory, and read-only `SELECT`-restricted `query_database()`. |
| `tools/duplicate_checker.py` | 70 | Case-insensitive `org_id`-scoped duplicate detection across both `ledger` and `processed_invoices`. |
| `tools/approval.py` | 128 | Human-in-the-loop gate: `_APPROVAL_CALLBACK` hook, single-use TTL-scoped `_APPROVED_ACTIONS` (`600s`), fail-closed durable persistence in `approval_events`. |
| `tools/ledger.py` | 196 | Write-boundary `Decimal` validation, approval token consumption, `BEGIN IMMEDIATE` serialization, active-vendor check, PO ownership/status/budget check, atomic dual-table insert. |
| `tools/verification.py` | 80 | `verify_ledger_entry()` tool querying `ledger` joined with `vendors` to verify persisted ID, invoice number, and amount within `0.01` tolerance. |
| `tools/supabase_storage.py` | 131 | Supabase REST Storage client (`upload_org_invoice`, `list_org_invoices`, `ensure_local_org_invoice`, `sync_org_invoices_to_local`) isolating `org_{id}/` buckets with local cache. |
| `tools/report.py` | 79 | `generate_report()`: produces structured Markdown execution audit reports with status badges, evidence dictionary, and step trace table. |
| `company_system/schema.sql` | 106 | Multi-tenant DDL defining 8 core tables (`organizations`, `users`, `vendors`, `purchase_orders`, `ledger`, `processed_invoices`, `approval_events`, `process_runs`) + unique index. |
| `company_system/db_adapter.py` | 273 | Unified SQLite / PostgreSQL adapter: `LifoQueue(maxsize=6)` connection pool, `RowCompat`, `?` to `%s` translator, `PRAGMA`/`BEGIN IMMEDIATE`/`INSERT OR IGNORE`/`RETURNING id` translation. |
| `company_system/setup_db.py` | 77 | Schema deployment (`initialize_database`), PostgreSQL DDL adaptation (`SERIAL`, `DOUBLE PRECISION`), demo-only reset (`reset_demo_org`), and test reset (`reset_database`). |
| `company_system/seed_data.py` | 147 | Seeds Demo org (`Radha Madhav Enterprises`, `org_id=1`), Demo user, 26 vendors with banking/UPI metadata, 24 POs, and 1 paid seed invoice (`INV-2024-0035`). |
| `main.py` / `app.py` | 82 / 373 | Interactive `Rich` CLI runner (`main.py`) and legacy Streamlit interface (`app.py`). |
| `tests/conftest.py` & `test_all_scenarios.py` | 22 / 465 | `autouse` DB reset & offline mock fixture (`conftest.py`) and 18 comprehensive scenario tests (`test_all_scenarios.py`). |
| `Dockerfile` & `render.yaml` | 23 / 13 | Two-stage Node 22 + Python 3.12 container build and Render Docker web service specification (`/api/health`). |

**Table 2.2: Frontend React/TypeScript Component Inventory (`frontend/src/`)**

| Component / File | Lines | Primary Responsibility |
|:---|---:|:---|
| `App.tsx` | 1,026 | Top-level SPA state, SSE stream consumer with 500ms UI pacing queue, auth lifecycle, resizable split pane (`24%–72%`), tab routing, Razorpay JS SDK integration. |
| `main.tsx` & `types.ts` | 10 / 80 | React root mount (`main.tsx`) and TypeScript domain interfaces (`HealthInfo`, `InvoiceFile`, `RunStep`, `ApprovalPrompt`, `TokenUsage`, `RunCompletedPayload`, `ProcessRunRecord`, `ErpState`). |
| `utils/format.ts` | 127 | UTC-to-local date formatting, currency formatting, RFC-4180 CSV exporter, `TOOL_META` labels, and 6 curated `SAMPLE_INVOICES` presets. |
| `components/BatchQueuePanel.tsx` | 797 | Non-blocking Park & Resume queue builder, search/type filter, 1200ms polling while active, inline Approve/Reject, `Approve All Pending`, token toggle, portal preview drawer. |
| `components/RunHistory.tsx` | 659 | 5 KPI summary cards (including time-saved metric), search/status filters, CSV export, inline `Pay Now`, split-view slide-over Audit Report + PDF/Image preview drawer. |
| `components/ErpExplorer.tsx` | 494 | Tabbed ERP explorer (`purchase_orders`, `ledger`, `vendors`, `approval_events`), vendor creation & active/suspend toggle, PO creation, CSV export, `Pay Now` trigger. |
| `components/SettingsModal.tsx` | 458 | Model selector (Server Default, Groq GPT-OSS-20B, Llama-3.3-70B, Gemini 3.8 Flash, Deterministic), Hybrid/ReAct switch, token telemetry toggle, avatar upload, per-org Razorpay config, Demo DB reset. |
| `components/LoginView.tsx` | 412 | 1-Click Demo Workspace button, Email/JWT Sign In & Create Organization tabs, dynamic Google Identity Services button loader (`GOOGLE_CLIENT_ID`). |
| `components/DecisionPanel.tsx` | 408 | Real-time evaluating animation, interactive `Human Approval Required` card, final decision badge, token usage strip, 6-card invoice summary grid, contextual `Pay Now` button. |
| `components/CommandBar.tsx` | 404 | Natural-language command input, file attachment, dual Web Speech API (`en-IN` live preview) + `MediaRecorder` Whisper audio capture with character-typing animation. |
| `components/AppHeader.tsx` | 378 | Sticky top bar with animated sliding navigation pill (`Live Run`, `Batch Queue`, `Run History`, `ERP Explorer`), workspace badge, and profile dropdown menu. |
| `components/ExecutionPipeline.tsx` | 372 | 4-stage visual stepper (`Extract Invoice` -> `Verify Vendor & PO` -> `Approval Check` -> `Post to Ledger`) with live active timer pausing during human approval. |
| `components/PaymentModal.tsx` | 358 | Dual-rail settlement modal: live UPI QR generator (`qrcode.react` `upi://pay` URI + optional 12-digit UTR) and Razorpay Checkout (Test Mode) trigger + receipt view. |
| `components/AuthModal.tsx` | 231 | Workspace session card, non-demo organization rename form, Demo Workspace switcher, and sign-out action. |
| `components/AuditReportView.tsx` | 173 | Custom lightweight Markdown-to-Tailwind renderer (headings, blockquotes, tables, bullet lists, inline code/bold) + executive summary extractor. |
| `components/InvoiceUpload.tsx` & `InvoiceConfiguration.tsx` | 163 / 146 | Drag-and-drop / click-to-browse uploader with PDF thumbnail preview, approval threshold input, Auto-Approve switch, and collapsible advanced settings. |
| `components/AgentToolTrace.tsx` & `SampleInvoiceSelector.tsx` | 137 / 121 | Expandable step-by-step JSON request/output inspector and 6-scenario quick selector dropdown. |
| `components/DocumentPreview.tsx`, `ConfirmResetModal.tsx`, `AgentRunButton.tsx` | 86 / 61 / 44 | Live PDF iframe / image preview card, destructive Demo reset confirmation modal, and primary run state button. |

### 2.3 Technology Stack Analysis

Every library and runtime component listed in Table 2.3 is directly verified from `requirements.txt`, `frontend/package.json`, and `Dockerfile`.

**Table 2.3: Core Technology Stack & Verified Package Dependencies**

| Layer | Technology / Package | Version Constraint | Engineering Purpose in Codebase |
|:---|:---|:---|:---|
| **Web API Runtime** | `fastapi`, `uvicorn[standard]`, `pydantic`, `python-multipart` | `>=0.115.0`, `>=0.30.0`, `>=2.0.0`, `>=0.0.9` | Asynchronous ASGI web server, Pydantic schema validation, multipart PDF/audio uploads, SSE `StreamingResponse`. |
| **LLM Abstraction** | `litellm` | `>=1.40.0` | Unified completion interface across Gemini, Groq (`groq/`), OpenAI, and Anthropic without vendor lock-in. |
| **PDF & Vision OCR** | `pdfplumber`, `pypdf`, `pymupdf`, `rapidocr-onnxruntime` | `>=0.11.0`, `>=5.0.0`, `>=1.24.0`, `>=1.3.0` | Layered extraction: layout-aware PDF text (`pdfplumber`), fallback text (`pypdf`), PNG rasterization/thumbnails (`pymupdf`), local CPU OCR (`RapidOCR`). |
| **Database & HTTP** | `sqlite3` (stdlib), `psycopg[binary]`, `httpx` | stdlib, `>=3.2.0`, `>=0.27.0` | Embedded zero-config SQLite fallback, pooled Supabase PostgreSQL driver, async/sync REST calls for Google TokenInfo, Whisper, Supabase Storage, Razorpay. |
| **Frontend UI** | `react`, `react-dom`, `typescript`, `vite` | `^19.3.1`, `~7.0.2`, `^8.4.0` | Strongly typed SPA with fast Vite bundling and proxy configuration. |
| **Styling & Icons** | `tailwindcss`, `@tailwindcss/vite`, `lucide-react`, `qrcode.react` | `^4.3.5`, `^1.83.0`, `^4.2.0` | Clean enterprise utility styling, custom CSS keyframe transitions (`index.css`), monochrome iconography, SVG UPI QR rendering. |
| **Testing & CLI** | `pytest`, `rich`, `streamlit`, `oxlint` | `>=8.0.0`, `>=13.0.0`, `>=1.35.0`, `^1.94.0` | Automated scenario suite (`tests/`), terminal execution UX (`main.py`), legacy UI (`app.py`), frontend static linter. |

### 2.4 Runtime Configuration Parameters (`config.py`)

System behavior is centralized in `config.py` and hydrated via `python-dotenv`. Table 2.4 documents all configuration parameters and environment integrations referenced across `config.py`, `api/auth.py`, `api/server.py`, `agent/core.py`, `company_system/db_adapter.py`, and `tools/supabase_storage.py`.

**Table 2.4: Environment & Runtime Configuration Variables (`config.py` & `.env`)**

| Variable | Default Value | Consuming Module(s) | Functional Role |
|:---|:---|:---|:---|
| `MODEL_NAME` | `"gemini/gemini-3.8-flash"` | `config.py`, `agent/core.py`, `tools/invoice_reader.py` | Default LiteLLM model string (auto-prefixed with `groq/` when `GROQ_API_KEY` is present for Llama/Qwen/GPT-OSS). |
| `AGENT_MODE` | `"hybrid"` | `config.py`, `agent/core.py` | Selects `"hybrid"` (1 intent call + deterministic pipeline) or `"react"` (multi-step tool-calling loop). |
| `MAX_STEPS` | `15` | `config.py`, `agent/core.py` | Hard upper bound on tool-loop iterations to prevent runaway execution. |
| `APPROVAL_THRESHOLD` | `1000.00` | `config.py`, `agent/core.py`, `tools/ledger.py`, `api/server.py` | Monetary limit above which human approval is cryptographically/transactional required. |
| `MAX_RETRIES` | `3` | `config.py`, `agent/core.py` | Retry budget for transient HTTP `429` rate-limit and `503` provider errors in `_llm_step`. |
| `LLM_TIMEOUT_SECONDS` | `30.0` | `config.py`, `agent/core.py`, `tools/invoice_reader.py` | Per-request LiteLLM network timeout before falling back cleanly. |
| `DATABASE_URL` | Unset (SQLite) | `company_system/db_adapter.py` | Enables pooled PostgreSQL (Supabase) mode when non-empty; otherwise uses `company_system/company.db`. |
| `JWT_SECRET` | `"afc-local-dev-jwt-secret-change-in-prod"` | `api/auth.py` | HMAC-SHA256 signing secret for stateless 24-hour `afc_jwt` tokens. |
| `GOOGLE_CLIENT_ID` | Unset (Optional) | `api/auth.py`, `api/server.py` | Enables Google Sign-In button in `LoginView` and validates `aud` claim on `/api/auth/google`. |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_INVOICE_BUCKET` | Unset / `"invoices"` | `tools/supabase_storage.py` | Enables private `org_{id}/` object storage sync for multi-tenant invoice files (`org_id > 1`). |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Unset (Optional) | `api/server.py` | Fallback Razorpay credentials for Demo org (`org_id = 1`) and webhook `X-Razorpay-Signature` verification. |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | Unset (Optional) | `agent/core.py`, `tools/invoice_reader.py`, `api/server.py` | Provider credentials for LLM reasoning, multimodal Vision OCR, and Whisper audio transcription. |


---

## CHAPTER 3: AGENTIC EXECUTION CORE & MULTIMODAL EXTRACTION PIPELINE

### 3.1 Dual-Mode Execution: Intentional Hybrid, ReAct, and Deterministic Fallback

The core intelligence layer resides in `agent/core.py` (`AutonomousAgent`, 746 lines). Recognizing the trade-offs between natural-language adaptability and deterministic financial rigor, `AutonomousAgent` supports three seamless execution modes determined by `config.AGENT_MODE` (or per-run override `mode` passed from `/api/runs/start` or `/api/batch/start`) and API key availability (`_check_api_credentials()`):

1. **Intentional Hybrid Mode (`AGENT_MODE="hybrid"`, Default):**  
   When an API key is available and `_llm_step` has not been explicitly monkeypatched for ReAct testing (`"_llm_step" not in self.__dict__`), `agent.run()` executes **exactly one** lightweight LLM call (`_parse_intent_llm`) without transmitting the 7 verbose `TOOL_SCHEMAS`. This single call extracts a compact JSON intent payload (`intent`, `vendor_hint`, `file_hint`, `sql_query`) and immediately delegates step orchestration to the deterministic accounting state machine (`_heuristic_step`). In `test_16_hybrid_mode_uses_single_intent_call_and_tracks_tokens`, this approach completes an analytical query in `135` total tokens (`110` prompt + `25` completion, `1` LLM call), eliminating the ~15,000+ token overhead of multi-turn tool calling.
2. **Full ReAct Tool-Calling Mode (`AGENT_MODE="react"`):**  
   When configured via `SettingsModal` or environment variable, each iteration up to `MAX_STEPS` (`15`) invokes `_llm_step(messages, task, memory)` via `litellm.completion()` with `tools=self.tool_schemas` and `tool_choice="auto"`. Temperature is fixed at `0.0` (except for `gemini-3` models where LiteLLM handles reasoning parameters natively). Even in ReAct mode, `AutonomousAgent.run()` enforces deterministic Python boundaries—such as pre-approval PO existence/overrun guards before invoking `request_user_approval` and stripping bulky `raw_text` from tool messages fed back to the LLM context.
3. **Offline Deterministic Heuristic Engine (Zero-Key Fallback):**  
   If `"Deterministic Engine"` is selected in the UI, no API key is configured, or an LLM provider suffers a sustained rate limit (`> 3s` retry wait) or outage, the agent transparently executes `_heuristic_step()` using deterministic keyword classification, vendor prefix/first-token matching, PO validation, and database verification with zero LLM calls (`reasoning.source = "deterministic fallback"`).

### 3.2 Agent State Machine & Early-Halt Safety Transitions

Every invoice or query passes through a strictly bounded execution loop (`step_idx` from `1` to `self.max_steps`). **Figure 3.1** depicts the state transitions implemented in `AutonomousAgent.run()` (`agent/core.py`, lines 37–332).

```mermaid
flowchart TD
    Start(["User Task / Batch File"]) --> CredCheck{"API Key & Mode?"}
    CredCheck -->|"hybrid & key"| HybridLLM["_parse_intent_llm (1 Call, max_tokens=180)"]
    HybridLLM -->|"JSON OK"| Loop
    HybridLLM -->|"Failed / None"| DetFallback["Deterministic Fallback"] --> Loop
    CredCheck -->|"react & key"| ReAct["_llm_step (LiteLLM + TOOL_SCHEMAS)"] --> Loop
    CredCheck -->|"No key / Deterministic"| DetFallback

    Loop{"Step 1..MAX_STEPS"} --> ToolSel{"Tool Call?"}
    ToolSel -->|"No tool calls"| Verif["OutcomeVerifier.verify_execution(memory)"]
    ToolSel -->|"search_invoices"| ExecTool["execute_tool()"]
    ToolSel -->|"read_invoice"| ExecTool
    ToolSel -->|"check_duplicate"| ExecTool
    ToolSel -->|"query_database"| ExecTool
    ToolSel -->|"request_user_approval"| POGuard{"Pre-Approval PO Check"}
    POGuard -->|"Missing PO / Overrun"| HaltRev(["Halt: REVIEW_REQUIRED"])
    POGuard -->|"PO OK or No PO"| ExecTool
    ToolSel -->|"insert_ledger_entry"| ExecTool
    ToolSel -->|"verify_ledger_entry"| ExecTool

    ExecTool --> EarlyCheck{"Safety / Validation Halt?"}
    EarlyCheck -->|"is_duplicate"| HaltDup(["Halt: DUPLICATE_BLOCKED"])
    EarlyCheck -->|"is_malformed"| HaltMal(["Halt: MALFORMED_BLOCKED"])
    EarlyCheck -->|"needs_review (no PO)"| HaltRev
    EarlyCheck -->|"blocked (path/ext)"| HaltAcc(["Halt: ACCESS_BLOCKED"])
    EarlyCheck -->|"PO amount overrun"| HaltRev
    EarlyCheck -->|"insert_ledger failed"| HaltRev
    EarlyCheck -->|"approved == False"| HaltRej(["Halt: APPROVAL_REJECTED"])
    EarlyCheck -->|"Continue"| MemUpd["WorkingMemory.add_step() + SSE emit"] --> Loop

    HaltDup --> Verif
    HaltMal --> Verif
    HaltRev --> Verif
    HaltAcc --> Verif
    HaltRej --> Verif

    Verif -->|"passed & COMPLETED"| Done(["COMPLETED + Markdown Audit Report"])
    Verif -->|"safe_halt or failed"| ReportHalt(["Safe Halt / FAILED + Audit Report"])
```
**Figure 3.1: Agent Execution State Machine & Safety Halt Transitions**

Crucially, `AutonomousAgent.run()` enforces an explicit **Pre-Approval PO Existence & Budget Guard** (lines 135–157) before `request_user_approval` can ever be called: if `memory.facts` contains `po_number` and `total_amount`, it queries `purchase_orders` for the active `org_id` and immediately halts with `REVIEW_REQUIRED` if the PO is missing or `inv_amt > approved_amount`. Consequently, human approvers are never asked to approve an invoice that violates PO budget policy.

### 3.3 Lightweight Intent Extraction & Rate-Limit Resilience

In `_parse_intent_llm()` (`agent/core.py`, lines 412–477), the system prompt instructs the LLM to return a single JSON object classifying the natural-language task into one of three intents:
- `list_invoices`: read-only discovery of available invoice files.
- `query_ledger`: read-only analytical SQLite/SQL `SELECT` query over `ledger`, `vendors`, or `purchase_orders`.
- `process_invoice`: end-to-end AP extraction, validation, approval, ledger posting, and verification, optionally accompanied by `vendor_hint` or `file_hint`.

Both `_parse_intent_llm()` and `_llm_step()` implement provider-aware rate-limit resilience:
- **HTTP `429` Wait Parsing:** Using regex `r"try again in\s+([\d.]+)\s*s"`, `_llm_step()` extracts the provider's suggested cooldown (e.g., Groq's `"try again in 1.5975s"`), applies `math.ceil()`, and sleeps up to `3s`. If the requested wait exceeds `3s`, `_llm_step()` aborts retries immediately (`break`) and drops cleanly into `_heuristic_step()` so interactive runs do not stall for 15–60 seconds.
- **Model Auto-Prefixing:** When `GROQ_API_KEY` is configured and `self.model_name` references `gpt-oss`, `llama`, or `qwen` without a `groq/` prefix, `__init__` automatically normalizes it to `groq/{model_name}` for LiteLLM routing.
- **Token Telemetry Accumulation:** `_extract_usage()` aggregates `prompt_tokens`, `completion_tokens`, `total_tokens`, and `llm_calls` across both intent parsing, ReAct steps, and any nested LLM/Vision extraction calls inside `tools/invoice_reader.py` (`tool_result["llm_usage"]`).

### 3.4 Seven-Tool Registry & Function Schema Contracts

All external interactions available to the agent are mediated through `tools/registry.py` (221 lines), which pairs OpenAI/LiteLLM JSON schemas (`TOOL_SCHEMAS`) with Python callables (`TOOL_FUNCTIONS`) inside an exception-catching `execute_tool()` wrapper. Table 3.1 specifies all seven registered tools.

**Table 3.1: Registered Agent Tools (`tools/registry.py`) and Execution Contracts**

| Tool Name | Source File | Key Arguments | Safety Guards & Return Contract |
|:---|:---|:---|:---|
| `search_invoices` | `tools/invoice_search.py` | `vendor_name`, `query` | Syncs private Supabase Storage (`org_id > 1`); prioritizes exact filename match; peeks JSON/PDF metadata; sorts descending by `invoice_date`. |
| `read_invoice` | `tools/invoice_reader.py` | `file_path` | Path traversal sandbox (`resolved_path.relative_to(invoice_root)`); extension allowlist; extracts JSON, PDF text, Vision OCR, or RapidOCR; checks `po_number`. |
| `check_duplicate` | `tools/duplicate_checker.py` | `invoice_number` | Scopes by `get_current_org_id()`; queries both `ledger` (joined with `vendors`) and `processed_invoices` case-insensitively (`UPPER()`). |
| `query_database` | `tools/database.py` | `query`, `params` | Regex guard `^SELECT\b` blocking `INSERT`/`UPDATE`/`DELETE`/`DROP`; returns `{success, count, rows}`. |
| `request_user_approval` | `tools/approval.py` | `question`, `context` | Invokes `_APPROVAL_CALLBACK` (SSE/Batch/test) or console input; fails closed if `approval_events` DB write fails; issues 600s single-use grant in `_APPROVED_ACTIONS`. |
| `insert_ledger_entry` | `tools/ledger.py` | `invoice_number`, `vendor_id`, `amount`, `currency`, `due_date`, `po_number`, `notes`, `file_path`, `user_approved` | Re-validates `Decimal > 0`, 3-letter currency, `consume_approval` above threshold, `BEGIN IMMEDIATE` lock, active vendor, PO ownership/open/budget, atomic dual write. |
| `verify_ledger_entry` | `tools/verification.py` | `ledger_entry_id`, `expected_invoice_number`, `expected_amount` | Queries `ledger` joined with `vendors`; verifies existence, case-insensitive invoice match, and numeric tolerance `<= 0.01`. |

### 3.5 Multimodal Invoice Extraction (`tools/invoice_reader.py`)

Real-world AP departments receive heterogeneous files ranging from clean structured JSON and single-column digital PDFs to multi-column SaaS statements, scanned image PDFs, and mobile camera photos. `tools/invoice_reader.py` (480 lines) implements a multi-tier extraction cascade designed to minimize LLM cost while maximizing recall across formats (**Figure 3.2** and **Table 3.2**).

```mermaid
flowchart LR
    In(["read_invoice(file_path)"]) --> Sandbox{"Path inside org invoice_root & allowed ext?"}
    Sandbox -->|"No"| Block(["Return blocked=True"])
    Sandbox -->|".json"| JSON["json.load()"] --> Val["_validate_invoice()"]
    Sandbox -->|".png/.jpg/.jpeg/.webp"| ImgKey{"Vision LLM Key Set?"}
    ImgKey -->|"Yes"| VisLLM["_extract_with_llm(image_b64)"] --> Val
    ImgKey -->|"No / Fail"| ImgOCR["RapidOCR on image bytes"] --> ParseTxt["_parse_text_invoice()"]
    Sandbox -->|".pdf"| PDFTxt["_extract_pdf_text (pdfplumber -> pypdf)"]
    PDFTxt --> HasTxt{"Selectable text present?"}
    HasTxt -->|"Yes"| ParseTxt
    HasTxt -->|"No (Scanned)"| ScanVis{"Vision LLM Key Set?"}
    ScanVis -->|"Yes"| RenderPNG["pymupdf 150 DPI -> base64 PNG (max 2 pages)"] --> VisLLM
    ScanVis -->|"No / Fail"| ScanOCR["_ocr_pdf_pages (pymupdf + RapidOCR)"] --> HasOCRTxt{"OCR text found?"}
    HasOCRTxt -->|"No"| Unread(["is_malformed=True, needs_review=True"])
    HasOCRTxt -->|"Yes"| ParseTxt
    ParseTxt --> Regex["Regex labels + fallback vendor/amount/INR patterns"]
    Regex --> Missing{"Invalid vendor or missing inv#/amount/PO?"}
    Missing -->|"Yes & LLM key"| TxtLLM["_extract_with_llm(text)"] --> Val
    Missing -->|"No"| Val
```
**Figure 3.2: Multimodal Invoice Extraction & Validation Pipeline**

**Table 3.2: Invoice Extraction Pathways & Normalization Rules (`tools/invoice_reader.py`)**

| Source Format | Primary Mechanism | Fallback / Escalation | Normalization & Review Rules |
|:---|:---|:---|:---|
| **Structured JSON** (`.json`) | Direct `json.load()` object decoding | Rejects syntax errors or non-dict payloads (`is_malformed=True`) | Requires `invoice_number`, `vendor_name`, and `total_amount > 0`; sets `needs_review=True` if `po_number` is absent. |
| **Digital PDF** (`.pdf` with text) | `pdfplumber` text extraction -> `pypdf.PdfReader` fallback -> structured regex labels (`invoice_number`, `vendor_name`, `invoice_date`, `due_date`, `po_number`, `currency`, `total_amount`) | If vendor looks invalid (e.g., placeholder text or punctuation prefix) or any of `(invoice_number, total_amount, po_number)` is missing, escalates to `_extract_with_llm(text=text)` | Strips bracket artifacts `[...]`; detects INR (`₹`, `INR`, `Rs.`) automatically; preserves `llm_usage` metrics for FinOps reporting. |
| **Scanned PDF** (`.pdf` without text) | `pymupdf` (`fitz`) renders up to 2 pages at `150` DPI to base64 PNG -> Multimodal Vision LLM (`_extract_with_llm`) | Local CPU OCR via `_ocr_pdf_pages()` (`pymupdf` + `RapidOCR` singleton `_OCR_ENGINE`) -> `_parse_text_invoice()` | Returns `pdf_scan_unreadable` (`needs_review=True`) if zero readable characters can be recovered. |
| **Camera / Scan Image** (`.png`, `.jpg`, `.jpeg`, `.webp`) | Multimodal Vision LLM on base64 image when `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` is configured | Local `RapidOCR` directly on raw image bytes -> `_parse_text_invoice()` | Flags `image_unreadable` if OCR returns empty text; ensures consistent output schema across all 4 input types. |

### 3.6 Working Memory, Outcome Verification & Audit Reporting

During execution, `WorkingMemory` (`agent/memory.py`, 85 lines) records ordered `StepRecord` instances and automatically promotes confirmed attributes (`invoice_number`, `vendor_id`, `vendor_name`, `total_amount`, `amount`, `po_number`, `ledger_entry_id`) into `memory.facts` whenever `result.get("success")` is true. Failed tool invocations are appended to `memory.errors_encountered`.

Once the agent loop exits, `OutcomeVerifier.verify_execution(memory)` (`agent/verifier.py`, 129 lines) serves as an **independent deterministic auditor**:
- **Ledger Write Verification:** If `ledger_entry_id` exists in `memory.facts`, `OutcomeVerifier.audit_ledger_entry()` opens a fresh database connection, queries `SELECT * FROM ledger WHERE id = ?`, and checks `invoice_number`, `vendor_id`, `amount` (tolerance `<= 0.01`), `currency`, and `due_date` against the `insert_ledger_entry` step arguments, also verifying that any `verify_ledger_entry` tool result agreed.
- **Safe-Halt Precedence:** Prior to checking read-only query success, `verify_execution()` scans steps in reverse for any abort condition (`is_duplicate`, `is_malformed`, `needs_review`, `blocked`, `not approved`, or failed `insert_ledger_entry`). When found, it returns `{"passed": False, "safe_halt": True, ...}`, guaranteeing that searching an invoice before halting on a duplicate never masquerades as task completion.
- **Write-Intent Protection:** If `memory.goal` contains write verbs (`process`, `enter`, `record`, `post`, `pay`, `submit`, `create`, `book`) and no `ledger_entry_id` was verified, verification strictly fails (`passed: False`), as enforced in `test_10_processing_task_is_not_verified_by_invoice_search_alone`.
- **Read-Only Evidence:** Read-only tasks succeed only when `query_database` or `search_invoices` succeeded with zero prior step errors.

Finally, `generate_report()` (`tools/report.py`, 79 lines) transforms the verified outcome, evidence dictionary, and step trace into a structured Markdown audit document (`# 📋 Autonomous Finance Clerk — Execution Audit Report`) displayed in both the CLI (`Rich` Markdown) and the web UI (`AuditReportView.tsx`).

---

## CHAPTER 4: DATABASE SCHEMA, DUAL-BACKEND ADAPTER & LEDGER INTEGRITY

### 4.1 Multi-Tenant Entity-Relationship Design

The persistence schema is defined declaratively in `company_system/schema.sql` (106 lines) and augmented with idempotent runtime migrations in `api/server.py` (`_ensure_avatar_column`, `_ensure_vendor_bank_columns`, `_ensure_duration_column`, `_ensure_batch_table`, `_ensure_org_razorpay_columns`). **Figure 4.1** presents the complete Entity-Relationship (ER) diagram across all nine relational tables.

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ USERS : "employs"
    ORGANIZATIONS ||--o{ VENDORS : "registers"
    ORGANIZATIONS ||--o{ PURCHASE_ORDERS : "issues"
    ORGANIZATIONS ||--o{ LEDGER : "records"
    ORGANIZATIONS ||--o{ PROCESSED_INVOICES : "tracks"
    ORGANIZATIONS ||--o{ APPROVAL_EVENTS : "audits"
    ORGANIZATIONS ||--o{ PROCESS_RUNS : "logs"
    VENDORS ||--o{ PURCHASE_ORDERS : "fulfills"
    VENDORS ||--o{ LEDGER : "billed_in"
    VENDORS ||--o{ PROCESSED_INVOICES : "submitted"
    LEDGER ||--o{ PROCESSED_INVOICES : "linked_entry"

    ORGANIZATIONS {
        int id PK
        text name
        text slug UK
        text razorpay_key_id "runtime col"
        text razorpay_key_secret "runtime col"
        timestamp created_at
    }
    USERS {
        int id PK
        text email UK
        text name
        text password_hash
        text auth_provider
        text avatar_url "runtime col"
        int org_id FK
        text role
        timestamp created_at
    }
    VENDORS {
        int id PK
        int org_id FK
        text name
        text tax_id "UK(org_id,tax_id)"
        text email
        text payment_terms
        text status "active|suspended|blacklisted"
        text bank_name
        text bank_account
        text ifsc_or_routing
        text upi_id
        timestamp created_at
    }
    PURCHASE_ORDERS {
        int id PK
        int org_id FK
        text po_number "UK(org_id,po_number)"
        int vendor_id FK
        text description
        real approved_amount
        text status "open|fulfilled|cancelled"
        timestamp created_at
    }
    LEDGER {
        int id PK
        int org_id FK
        text invoice_number "UK idx(org_id,vendor_id,UPPER(invoice_number))"
        int vendor_id FK
        text po_number
        real amount
        text currency
        text due_date
        text status "pending|approved|paid|rejected"
        text entered_by
        timestamp entered_at
        text notes
    }
    PROCESSED_INVOICES {
        int id PK
        int org_id FK
        text invoice_number "UK(org_id,invoice_number)"
        int vendor_id FK
        text file_path
        timestamp processed_at
        int ledger_entry_id FK
    }
    APPROVAL_EVENTS {
        int id PK
        int org_id FK
        text invoice_number
        real amount
        text decision "approved|rejected"
        text decision_source
        text context_json
        timestamp decided_at
    }
    PROCESS_RUNS {
        int id PK
        int org_id FK
        text task
        text invoice_number
        text vendor_name
        real amount
        text status
        text decision
        text reason
        text report
        real duration_sec "runtime col"
        timestamp created_at
    }
    BATCH_RUNS {
        text batch_id PK
        text created_at
        int completed
        text payload_json "contains org_id & items"
        timestamp updated_at
    }
```
**Figure 4.1: Multi-Tenant ERP & Audit Database Entity-Relationship Diagram**

### 4.2 Schema Constraints, Composite Uniqueness & Seed Dataset

Rather than enforcing global uniqueness on `tax_id`, `po_number`, or `invoice_number`, every tenant-scoped constraint in `company_system/schema.sql` is keyed as a composite constraint with `org_id`. This allows distinct organizations to maintain independent supplier registries and invoice numbering sequences without cross-tenant collision. Table 4.1 summarizes all relational constraints and indexes.

**Table 4.1: Relational Schema Summary, Constraints, and Unique Indexes**

| Table Name | Primary Key | Foreign Keys | Check / Uniqueness Constraints |
|:---|:---|:---|:---|
| `organizations` | `id` | — | `slug TEXT UNIQUE NOT NULL` |
| `users` | `id` | `org_id -> organizations(id)` | `email TEXT UNIQUE NOT NULL` |
| `vendors` | `id` | `org_id -> organizations(id)` | `status IN ('active', 'suspended', 'blacklisted')`; `UNIQUE(org_id, tax_id)` |
| `purchase_orders` | `id` | `org_id -> organizations(id)`, `vendor_id -> vendors(id)` | `status IN ('open', 'fulfilled', 'cancelled')`; `UNIQUE(org_id, po_number)` |
| `ledger` | `id` | `org_id -> organizations(id)`, `vendor_id -> vendors(id)` | `status IN ('pending', 'approved', 'paid', 'rejected')`; `UNIQUE INDEX idx_ledger_vendor_invoice_unique ON ledger(org_id, vendor_id, UPPER(invoice_number))` |
| `processed_invoices` | `id` | `org_id -> organizations(id)`, `vendor_id -> vendors(id)`, `ledger_entry_id -> ledger(id)` | `UNIQUE(org_id, invoice_number)` |
| `approval_events` | `id` | `org_id -> organizations(id)` | `decision IN ('approved', 'rejected')` |
| `process_runs` | `id` | `org_id -> organizations(id)` | Stores full Markdown `report` and active processing `duration_sec` |
| `batch_runs` | `batch_id` | — (created in `api/server.py`) | `payload_json` persists serialized batch items, token telemetry, and `org_id` |

`company_system/seed_data.py` (147 lines) populates the pre-seeded Demo workspace (`org_id = 1`, `Radha Madhav Enterprises`, slug `radha-madhav`, user `demo@radhamadhav.com`) with **26 vendors** (including `Acme Corp`, `Globex International`, `Initech Solutions`, `Umbrella Industries` [suspended], `Wayne Enterprises`, `Tata Consultancy Services Ltd.`, `Mahindra Logistics Ltd.`, `Raymond Limited`, `Blue Dart Express Ltd.` [suspended], `Bharti Airtel Ltd.`, `Lenovo India Pvt. Ltd.`, `Atlassian Pty Ltd.`, `Datadog Inc.`, `Slack Technologies LLC`, `Zoom Video Communications`, `Zoho Corporation`, `HCL Technologies Ltd.`, `Hyundai Motor India Ltd.`, `Amazon Web Services`, `Dell Technologies`, `Infosys Limited`, `Wipro Limited`, `Snowflake Inc.`, `Cloudflare Inc.`, `Zamp AI Inc.`, and `Gopi Gifts` with UPI ID `sunculpshukla@okaxis`), **24 Purchase Orders** (23 base POs plus `PO-2026-GG01` for `$500.00`), and **1 pre-existing paid ledger entry** (`INV-2024-0035`, `Globex International`, `$3,200.00`) specifically to trigger duplicate-invoice tests out of the box.

### 4.3 Unified SQLite & Supabase PostgreSQL Adapter (`db_adapter.py`)

To run identically on a developer's laptop (SQLite) and in cloud production on Render + Supabase (PostgreSQL) without duplicating SQL queries across 15+ files, `company_system/db_adapter.py` (273 lines) implements a transparent compatibility layer (`PgConnectionWrapper`, `PgBoundCursor`, `PgCursorWrapper`, `RowCompat`) activated whenever `DATABASE_URL` is non-empty (`is_postgres()`).

Key engineering features of `db_adapter.py` include:
- **Thread-Safe LifoQueue Connection Pool (`_PG_POOL`):** Maintains up to `6` warm `psycopg` connections (`queue.LifoQueue(maxsize=6)`) configured with `row_factory=dict_row`. On `.close()`, pooled connections execute `rollback()` to clear uncommitted transaction state and return to the LIFO pool instead of incurring TCP/TLS handshake latency per request.
- **Credential-Safe DSN Normalization (`_safe_pg_dsn`):** Splits and percent-encodes passwords via `urllib.parse.quote(unquote(pwd), safe="")`, avoiding DSN parse failures when Supabase database passwords contain special symbols (`@`, `#`, `/`, `%`).
- **Dual-Access `RowCompat` Wrapper:** Subclasses `dict` while supporting integer positional indexing (`row[0]`), and normalizes PostgreSQL `datetime`, `date`, and `Decimal` values to match SQLite string/float representations so upstream Python/UI code behaves uniformly.
- **Idempotent DDL & Sequence Synchronization:** `company_system/setup_db.py` converts `INTEGER PRIMARY KEY AUTOINCREMENT` to `SERIAL PRIMARY KEY` and `REAL` to `DOUBLE PRECISION`, while `sync_pg_sequences()` runs `setval(pg_get_serial_sequence(...), COALESCE(MAX(id), 1), true)` across all 8 core tables after explicit-ID seed inserts (`id = 1`) to avoid future primary-key collisions.

Table 4.2 details the exact SQL dialect translations implemented in `_translate_sql_for_pg()` and `_translate_qmarks()`.

**Table 4.2: SQLite-to-PostgreSQL Translation Rules in `company_system/db_adapter.py`**

| SQLite Idiom | PostgreSQL Translation | Safety / Edge-Case Handling |
|:---|:---|:---|
| Positional `?` placeholders | `%s` placeholders | `_translate_qmarks()` scans character-by-character tracking single-quoted string literals (`''` escapes) so `?` inside string values is never corrupted. |
| `BEGIN IMMEDIATE` / `BEGIN EXCLUSIVE` | `BEGIN` | Preserves cross-engine transaction start semantics in `tools/ledger.py`. |
| `PRAGMA table_info(tbl)` | `SELECT ordinal_position - 1 AS cid, column_name AS name, data_type AS type ... FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '{tbl}'` | Enables idempotent runtime column migrations (`avatar_url`, `duration_sec`, `razorpay_key_id`, `bank_name`, etc.) to work identically on Postgres. |
| `INSERT OR IGNORE INTO ...` | `INSERT INTO ... ON CONFLICT DO NOTHING` | Appends `ON CONFLICT DO NOTHING` only when `ON CONFLICT` is not already present. |
| Standard `INSERT INTO ...` | Appends `RETURNING id` (except `batch_runs`) | Populates `cursor.lastrowid` from `cur.fetchone()["id"]`, omitted for `executemany()` and `batch_runs` (whose PK is text `batch_id`). |

### 4.4 Race-Safe Ledger Posting & Purchase Order Budget Enforcement

`tools/ledger.py` (`insert_ledger_entry`, 196 lines) serves as the strict write boundary for financial records. Regardless of whether the caller is the Hybrid engine, a ReAct LLM tool call, or the Batch approval resolver (`_resolve_batch_item_decision`), `insert_ledger_entry()` enforces six invariants sequentially:

1. **Boundary Input Validation:** Trims `invoice_number` (non-empty), parses `amount` with `decimal.Decimal` (`is_finite()` and `> 0`), and validates `currency` against `^[A-Za-z]{3}$` before normalization to uppercase.
2. **Threshold & Cryptographic-Grade Grant Verification:** If `amount_value > Decimal(str(config.APPROVAL_THRESHOLD))`, it requires both `user_approved=True` **and** `consume_approval(invoice_number, amount)` (`tools/approval.py`). `_APPROVED_ACTIONS` binds each grant to `(UPPER(invoice_number), round(amount, 2))` with a `600s` TTL and `.pop()` single-use consumption—preventing an LLM from hallucinating `user_approved=True` without a recorded `approval_events` row.
3. **Write Serialization (`BEGIN IMMEDIATE`):** Acquires an immediate write lock before reading PO balances or inserting, preventing concurrent threads from racing past duplicate or budget checks.
4. **Organization-Scoped Active Vendor Verification:** Queries `vendors WHERE id = ? AND org_id = ?`, rejecting missing vendors or any vendor whose `status != 'active'` (`suspended` or `blacklisted`).
5. **Purchase Order Ownership, State & Remaining-Budget Enforcement:** If `po_number` is supplied, verifies that the PO exists in `org_id`, belongs to the exact `vendor_id`, has `status == 'open'`, and satisfies:
   $$\text{amount\_value} \le \text{approved\_amount} - \sum_{\substack{\text{status} \neq \text{'rejected'}}} \text{ledger.amount}$$
6. **Atomic Dual-Table Insert & Unique Index Guard:** Inserts into both `ledger` and `processed_invoices` inside one transaction. Even if two requests bypass application checks simultaneously (e.g., via PostgreSQL concurrency), `idx_ledger_vendor_invoice_unique` raises `IntegrityError`, which is caught and converted into `{"success": False, "is_duplicate": True, ...}` (verified by `test_14_simultaneous_duplicate_inserts_create_one_ledger_row`).

---

## CHAPTER 5: FASTAPI BACKEND, SSE STREAMING & PARK-AND-RESUME BATCH QUEUE

### 5.1 Complete REST & SSE API Specification

`api/server.py` (2,131 lines) exposes **35 REST/SSE API routes** across five functional groups plus 1 catch-all static SPA route (`@app.get("/{full_path:path}")`) serving `frontend/dist/index.html`. Tables 5.1 through 5.5 document every endpoint verbatim from `api/server.py`.

**Table 5.1: Health & Multi-Tenant Authentication Endpoints (`api/server.py`)**

| Method | Path | Request Payload / Auth | Response Summary & Notes |
|:---|:---|:---|:---|
| `GET` | `/api/health` | Optional JWT (`org_id` defaults to `1`) | Returns `status`, `model_name`, `agent_mode`, `litellm_available`, `has_api_key`, `approval_threshold`, `google_client_id`, `razorpay_configured`. |
| `GET` | `/api/auth/me` | Cookie `afc_jwt` or `Authorization: Bearer` | Returns active auth context (`authenticated`, `user_id`, `email`, `name`, `org_id`, `org_name`, `mode`, `avatar_url`). |
| `POST` | `/api/auth/signup` | `SignupRequest` (`name`, `email`, `password`, `organization_name`) | Validates email & `password >= 6 chars`; creates org with unique slug + PBKDF2 admin user; issues `afc_jwt` cookie (`409` on duplicate email). |
| `POST` | `/api/auth/login` | `LoginRequest` (`email`, `password`) | Verifies PBKDF2 hash via `hmac.compare_digest`; issues 24h `afc_jwt` cookie (`401` on invalid credentials). |
| `POST` | `/api/auth/google` | `GoogleAuthRequest` (`id_token`, optional `organization_name`) | Calls Google `/tokeninfo`; looks up user or auto-provisions org + admin user (`is_new_user`); issues `afc_jwt` cookie. |
| `POST` | `/api/auth/demo` | None | Issues signed `afc_jwt` cookie for pre-seeded Demo Organization (`org_id=1`, `Radha Madhav Enterprises`). |
| `POST` | `/api/auth/logout` | None | Deletes `afc_jwt` and `afc_session` cookies; returns `{"authenticated": False}`. |
| `POST` | `/api/auth/avatar` | `UpdateAvatarRequest` (`avatar_url`, max `600,000` chars) | Requires authenticated user (`401` otherwise); updates `users.avatar_url`. |
| `POST` | `/api/auth/organization` | `UpdateOrganizationRequest` (`organization_name`, `<= 100` chars) | Requires authenticated non-demo user (`403` for Demo `org_id=1`); updates `organizations.name` and re-issues JWT cookie. |

**Table 5.2: Invoice Management & Storage Endpoints (`api/server.py`)**

| Method | Path | Request Payload / Auth | Response Summary & Notes |
|:---|:---|:---|:---|
| `GET` | `/api/invoices` | Auth context (`org_id`) | Lists org invoices from Supabase Storage (`org_id > 1`) merged with local `org_N/` or Demo `invoices/` directory (sorted by filename). |
| `GET` | `/api/invoices/file/{filename}` | Path param `filename`, auth context | Resolves via `_safe_invoice_path`; downloads from Supabase Storage if missing locally (`org_id > 1`); serves inline PDF, image, or JSON. |
| `GET` | `/api/invoices/thumbnail/{filename}` | Path param `filename`, auth context | Serves image directly or rasterizes PDF page 0 at `72` DPI to PNG via `pymupdf` (`Cache-Control: no-store`). |
| `POST` | `/api/invoices/upload` | Multipart `file` (`UploadFile`) | Enforces extension allowlist (`.pdf`, `.json`, `.png`, `.jpg`, `.jpeg`, `.webp`) and path safety; writes locally and uploads to Supabase Storage (`org_id > 1`). |
| `POST` | `/api/invoices/upload-batch` | Multipart `files` (`List[UploadFile]`) | Batch-validates and uploads multiple invoices via `upload_org_invoice()`; returns `uploaded` metadata and `filenames`. |

**Table 5.3: Live Run SSE, Approval & Audio Endpoints (`api/server.py`)**

| Method | Path | Request Payload / Auth | Response Summary & Notes |
|:---|:---|:---|:---|
| `POST` | `/api/runs/start` | `StartRunRequest` (`task`, `filename`, `context`, `model_name`, `agent_mode`, `approval_threshold`, `auto_approve`) | Generates 12-char `run_id`, initializes per-run `queue.Queue`, spawns daemon `_execute_run_worker`, returns `{"run_id": ...}`. |
| `GET` | `/api/runs/{run_id}/stream` | Path param `run_id` | Async SSE `StreamingResponse` (`text/event-stream`) emitting `run_started`, `step`, `approval_required`, `approval_resolved`, and `run_completed`. |
| `POST` | `/api/runs/{run_id}/approve` | `ApprovalRequest` (`approved: bool`) | Sets `run_state["approval_result"]` and triggers `threading.Event.set()` to unblock paused live run. |
| `GET` | `/api/runs` | Auth context (`org_id`) | Queries `process_runs WHERE org_id = ? ORDER BY id DESC`. |
| `POST` | `/api/audio/transcribe` | Multipart `file` (`UploadFile`) | Proxies WebM/MP4 audio to Groq `whisper-large-v3-turbo` or OpenAI `whisper-1` with AP domain vocabulary prompt (`503` if unconfigured). |

**Table 5.4: Non-Blocking Batch Queue Endpoints (`api/server.py`)**

| Method | Path | Request Payload / Auth | Response Summary & Notes |
|:---|:---|:---|:---|
| `POST` | `/api/batch/start` | `StartBatchRequest` (`filenames`, `model_name`, `agent_mode`, `approval_threshold`, `auto_approve`) | Validates all filenames in org folder; creates 10-char `batch_id` in `_BATCHES` and `batch_runs`; spawns `_execute_batch_worker`; returns serialized batch. |
| `GET` | `/api/batches` | Auth context (`org_id`) | Ensures `_load_batches_db()` cache warm; filters batches by `org_id` in reverse chronological order, stripping private `pending_payload`. |
| `GET` | `/api/batch/{batch_id}` | Path param `batch_id`, auth context | Enforces `batch.org_id == org_id` (`404` otherwise); returns serialized batch counts, token telemetry, and item statuses. |
| `POST` | `/api/batch/{batch_id}/items/{item_id}/decide` | `ApprovalRequest` (`approved: bool`), auth context | Lock-free item decision via `_resolve_batch_item_decision()`: posts to ledger, audits via `OutcomeVerifier`, records `process_runs`, updates `batch_runs`. |
| `POST` | `/api/batch/{batch_id}/approve-all` | Path param `batch_id`, auth context | Snapshots all `WAITING_FOR_APPROVAL` items in batch, resolves each lock-free, persists single updated batch snapshot. |

**Table 5.5: ERP CRUD & Payment Settlement Endpoints (`api/server.py`)**

| Method | Path | Request Payload / Auth | Response Summary & Notes |
|:---|:---|:---|:---|
| `GET` | `/api/erp/state` | Auth context (`org_id`) | Returns `vendors`, `purchase_orders`, `ledger` (enriched with vendor bank/UPI fields), `processed_invoices`, and `approval_events` for `org_id`. |
| `POST` | `/api/erp/vendors` | `CreateVendorRequest` (`name`, `tax_id`, `email`, `payment_terms`, `status`, bank/UPI fields) | Validates status (`active`/`suspended`/`blacklisted`); inserts vendor under `org_id`; returns `409` on duplicate `(org_id, tax_id)`. |
| `PATCH` | `/api/erp/vendors/{vendor_id}/status` | `VendorStatusRequest` (`status`) | Updates `vendors.status WHERE id = ? AND org_id = ?` (`404` if missing in org). |
| `POST` | `/api/erp/purchase-orders` | `CreatePORequest` (`po_number`, `vendor_id`, `description`, `approved_amount`, `status`) | Validates `approved_amount > 0` and vendor ownership within `org_id`; inserts PO (`409` on duplicate `(org_id, po_number)`). |
| `POST` | `/api/erp/reset` | Auth context (`org_id`) | Strictly restricted to Demo workspace (`org_id == 1`, `403` otherwise); resets Demo rows via `reset_demo_org()` and clears Demo `batch_runs`. |
| `GET` | `/api/org/razorpay` | Auth context (`org_id`) | Returns `configured`, `key_id` (if stored in DB), and `using_demo_default` without ever exposing `razorpay_key_secret`. |
| `POST` | `/api/org/razorpay` | `RazorpayConfigRequest` (`key_id`, `key_secret`) | Saves or clears per-org Razorpay keys; allows updating `key_id` while retaining saved `key_secret` if omitted. |
| `POST` | `/api/ledger/{ledger_id}/razorpay/order` | Optional `RazorpayOrderRequest` (`currency`) | Creates live Razorpay order via `https://api.razorpay.com/v1/orders` in subunits (`max(100, round(amount*100))`) tagged with `ledger_id` & `org_id` notes. |
| `POST` | `/api/ledger/{ledger_id}/razorpay/verify` | `RazorpayVerifyRequest` (`razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`) | Verifies `HMAC-SHA256(key_secret, order_id|payment_id)` via `hmac.compare_digest` and atomically marks ledger `paid`. |
| `POST` | `/api/webhooks/razorpay` | Raw body + `X-Razorpay-Signature` header | Verifies HMAC-SHA256 against `RAZORPAY_WEBHOOK_SECRET` / `RAZORPAY_KEY_SECRET`; processes `payment.captured` idempotently. |
| `POST` | `/api/ledger/{ledger_id}/pay` | Optional `PayLedgerRequest` (`payment_ref`, `method`) | Atomic UPI / bank disbursement (`UPDATE ledger SET status = 'paid' ... WHERE LOWER(status) != 'paid'`), returning `409` on race. |
| `GET` | `/{full_path:path}` | Catch-all non-`api/` path | Serves static assets under `frontend/dist` or falls back to `frontend/dist/index.html` for client-side routing. |

### 5.2 Live Run Execution & Server-Sent Events (SSE) Synchronization

Single-invoice execution (`POST /api/runs/start`) spawns `_execute_run_worker` in a background daemon thread, propagating `set_current_org_id(org_id)` into the thread's `ContextVar`. As the agent iterates, `on_step` pushes step payloads into an in-memory `queue.Queue`, consumed asynchronously by `stream_run()` (`asyncio.sleep(0.1)` polling loop) and delivered to the browser's `EventSource`.

When human approval is required and `auto_approve` is `False`, `approval_handler()` creates a `threading.Event`, emits `approval_required`, and waits up to `300` seconds for `POST /api/runs/{run_id}/approve`. Notably, `approval_wait_sec` is accumulated separately and subtracted from total wall-clock elapsed time (`round(max(0.0, time.time() - run_started_ts - approval_wait_sec), 2)`), ensuring the reported `duration_sec` in `process_runs` accurately measures autonomous computation rather than human think-time. Moreover, if a live run approves an invoice that was simultaneously parked in a batch queue, `_sync_batch_items_on_approval()` automatically promotes matching `WAITING_FOR_APPROVAL` batch items to `COMPLETED`.

### 5.3 Non-Blocking "Park & Resume" Batch Queue Engineering

Traditional synchronous batch processors suffer from **head-of-line blocking**: if item #1 requires human approval (`> $1,000`), items #2 through #20 remain frozen waiting for human interaction. Furthermore, acquiring a global agent lock during human approval endpoints causes UI freezes whenever a batch worker is running.

`api/server.py` solves both problems via the **Park & Resume** architecture (**Figure 5.1**):

1. **Zero-Wait `non_blocking_approval_handler`:** Inside `_execute_batch_worker()` (lines 1234–1370), when an invoice exceeds `APPROVAL_THRESHOLD` (and `auto_approve` is `False`), the registered callback captures `question` and `context` into a local `parked_approval` dict and **immediately returns `False`**. The agent halts cleanly without touching the ledger, while `_execute_batch_worker` transitions that item to `WAITING_FOR_APPROVAL`, caches all validated fields inside `item["pending_payload"]` (including resolved `vendor_id`, `po_number`, `due_date`, `notes`, `file_path`), persists the snapshot to `batch_runs`, and advances immediately to the next invoice in the queue.
2. **Fine-Grained Lock Separation (`_RUN_LOCK` vs. `_BATCH_LOCK`):**  
   - `_RUN_LOCK` serializes `AutonomousAgent` runs (protecting global `config.APPROVAL_THRESHOLD` and `_APPROVAL_CALLBACK` during active execution).  
   - `_BATCH_LOCK` protects only fast in-memory dictionary mutations on `_BATCHES` (microseconds).  
   - `_resolve_batch_item_decision()` (lines 1569–1686) executes **without holding `_RUN_LOCK` or `_BATCH_LOCK`**: it temporarily marks the item `PROCESSING`, releases `_BATCH_LOCK`, calls `record_approval_decision(..., decision_source="batch_ui")`, invokes `insert_ledger_entry(..., user_approved=True)` (which runs all DB/PO validations), independently verifies persistence via `OutcomeVerifier.audit_ledger_entry()`, logs the `process_runs` row, and re-acquires `_BATCH_LOCK` briefly to apply the outcome. Consequently, users can approve or reject parked items instantaneously while other invoices are still actively running through the LLM worker!
3. **Large-Batch Rate-Limit Pacing & Startup Cache Warming:**  
   When processing batches exceeding `15` invoices (`len(item_ids) > 15`) with an LLM model, `_execute_batch_worker` inserts a `1.5s` pacing interval between items (`time.sleep(1.5)`) to stay within Groq/Gemini RPM budgets. Meanwhile, a daemon thread (`_warm_batches_cache()`) preloads `batch_runs` into `_BATCHES` on server startup so `GET /api/batches` responds from RAM without repeated SQLite/PostgreSQL deserialization.

```mermaid
sequenceDiagram
    participant UI as React BatchQueuePanel
    participant API as FastAPI Endpoints
    participant LockB as _BATCH_LOCK (Microsecond)
    participant Worker as _execute_batch_worker (_RUN_LOCK)
    participant DB as SQLite / Supabase DB

    UI->>API: POST /api/batch/start (filenames)
    API->>LockB: Create batch items [QUEUED]
    API->>DB: Upsert batch_runs snapshot
    API-->>UI: 200 OK (batch_id)
    API->>Worker: Spawn daemon thread

    loop For each item in batch
        Worker->>LockB: Mark item PROCESSING
        alt amount <= threshold
            Worker->>DB: Auto-approve + insert_ledger_entry + verify
            Worker->>LockB: Mark item COMPLETED
        else amount > threshold
            Note over Worker: non_blocking_approval_handler returns False immediately
            Worker->>LockB: Park as WAITING_FOR_APPROVAL + store pending_payload
            Worker->>DB: Persist batch_runs snapshot
            Note over Worker: Advances immediately to next queued item
        end
    end

    UI->>API: POST /api/batch/{id}/items/{item_id}/decide (approved=true)
    Note over API: Lock-free relative to _RUN_LOCK
    API->>LockB: Pop pending_payload & set PROCESSING
    API->>DB: record_approval_decision("batch_ui")
    API->>DB: insert_ledger_entry(user_approved=True) + OutcomeVerifier.audit_ledger_entry()
    API->>DB: Insert process_runs & save batch_runs snapshot
    API-->>UI: 200 OK (item COMPLETED, ledger_entry_id)
```
**Figure 5.1: Non-Blocking "Park & Resume" Batch Queue Sequence Diagram**

### 5.4 Voice Command Transcription Pipeline (Groq / OpenAI Whisper)

To enable hands-free AP operations, `CommandBar.tsx` and `POST /api/audio/transcribe` (`api/server.py`, lines 1083–1130) implement a dual-stage voice pipeline:
- **Browser-Side Live Preview:** While `MediaRecorder` captures `audio/webm;codecs=opus` (with `audio/webm` and `audio/mp4` fallbacks), `CommandBar.tsx` simultaneously launches browser `SpeechRecognition` (`lang = 'en-IN'`) to stream live interim transcripts through a smooth character-interpolation timer (`18ms` ticks).
- **Server-Side Whisper Refinement:** Upon recording stop, the recorded audio blob is posted to `/api/audio/transcribe`, which forwards it via `httpx.AsyncClient(timeout=20.0)` to **Groq (`whisper-large-v3-turbo`)** if `GROQ_API_KEY` is set, or **OpenAI (`whisper-1`)** if `OPENAI_API_KEY` is set, seeded with an AP domain prompt (`"Accounts Payable invoice processing for Tata Consultancy Services, Mahindra Logistics, Raymond Limited, Blue Dart, PO number, invoice number, ledger."`) to maximize accuracy on Indian enterprise vendor names and invoice terminology.


---

## CHAPTER 6: FRONTEND SINGLE-PAGE APPLICATION & SETTLEMENT WORKFLOWS

### 6.1 React 19 + TypeScript + Tailwind CSS Component Architecture

The client application in `frontend/src/` comprises **23 TypeScript/TSX modules totaling 7,145 lines**, compiled by **Vite (`^8.4.0`)** and styled with **Tailwind CSS v4 (`^4.3.5`)** and **Lucide React (`^1.83.0`)** icons. Rather than introducing heavy global state libraries, `App.tsx` (1,026 lines) manages workspace routing, SSE stream consumption, auth state, and modal coordination via strongly typed React hooks (`types.ts`) and browser `sessionStorage` / `localStorage` persistence.

A notable engineering detail in `App.tsx` (lines 140–163) is the **SSE UI Pacing Queue (`enqueueSseUiUpdate`)**: because the Hybrid deterministic pipeline completes 6–7 tool executions in milliseconds, raw SSE events would otherwise flash past instantaneously. `enqueueSseUiUpdate()` renders the first incoming step immediately and drains subsequent queued SSE events at `500ms` intervals (`sseDrainTimerRef`), giving finance reviewers clear visual feedback across the `ExecutionPipeline` and `AgentToolTrace` panels without altering actual backend execution speed.

### 6.2 Four-Tab Workspace & UX Telemetry Features

Authenticated users (via `LoginView.tsx`, supporting 1-Click Demo Workspace, Email/JWT Sign In/Up, or Google Sign-In) operate across four dedicated workspaces controlled by an animated navigation pill in `AppHeader.tsx`:

1. **Live Run Workspace (`activeTab === 'live'`):**
   - **Resizable Split-Pane Layout:** A draggable vertical divider (`handleStartResize`) allows users to adjust the left Document Intake/Preview column between `24%` and `72%` width (default `34%`, persisted in `localStorage` under `afc_left_width`), or collapse it entirely (`leftPanelOpen=false`) to expand the `ExecutionPipeline` (`wideLayout=true`).
   - **Intake & Configuration (`InvoiceUpload.tsx`, `SampleInvoiceSelector.tsx`, `InvoiceConfiguration.tsx`):** Supports drag-and-drop uploads (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.json`) with `72` DPI PDF thumbnails, 6 curated Demo presets (`zamp_ZMP-2026-1094.pdf`, `gopi_gifts_INV-2026-0001.pdf`, `tcs_INV-2026-4410.pdf`, `mahindra_INV-2026-8821_scanned.pdf`, `raymond_INV-2026-3092_overrun.pdf`, `tcs_INV-2026-4415_missing_po.pdf`), configurable `Approval Threshold ($)`, `Auto-Approve` toggle, and custom task instructions.
   - **Command Bar & Pipeline Telemetry (`CommandBar.tsx`, `ExecutionPipeline.tsx`, `DecisionPanel.tsx`, `AgentToolTrace.tsx`):** Combines natural-language/voice task entry, a 4-stage pipeline stepper (with an active elapsed timer that pauses while waiting on human approval), FinOps token telemetry (`prompt_tokens`, `completion_tokens`, `total_tokens`, `llm_calls`), a 6-card extracted fact summary, inline Approval prompt, and expandable step-by-step JSON argument/output traces.
2. **Batch Queue Workspace (`BatchQueuePanel.tsx`, 797 lines):**
   - Enables multi-file upload, filename/type (`ALL`, `PDF`, `JSON`) filtering, and non-blocking queueing.
   - Polls `/api/batches` every `1200ms` only while `!b.completed`, displaying per-item live timers (`500ms` tick), status badges (`QUEUED`, `PROCESSING`, `WAITING_FOR_APPROVAL`, `COMPLETED`, `REVIEW_REQUIRED`, `DUPLICATE_BLOCKED`, etc.), optional per-item and batch-aggregate token counters, individual `Approve`/`Reject` actions, bulk `Approve All Pending`, and a `createPortal`-mounted slide-over PDF/image preview drawer.
3. **Run History Workspace (`RunHistory.tsx`, 659 lines):**
   - Aggregates five KPI cards: *Total Runs*, *Approved & Posted*, *Held / Blocked*, *Approved Volume*, and *Time Saved* (benchmarked against a `~10m` manual processing baseline per invoice vs. recorded `duration_sec`).
   - Provides status filtering, sorting by amount/date, RFC-4180 CSV export (`downloadCsv`), inline `Pay Now` buttons for unpaid posted entries, and a split-view slide-over Audit Report + Invoice Preview drawer rendered by `AuditReportView.tsx`.
4. **ERP Explorer Workspace (`ErpExplorer.tsx`, 494 lines):**
   - Exposes four searchable, CSV-exportable ERP views (`Purchase Orders`, `AP Ledger`, `Vendors`, `Approval Trail`) scoped to the active tenant, plus self-serve forms to add vendors (with bank/IFSC/UPI metadata), toggle vendor status (`active` <-> `suspended`), create purchase orders, and initiate payouts.

### 6.3 Dual-Rail Vendor Settlement: UPI QR & Razorpay Checkout

Once an invoice is posted to `ledger` (`status = 'pending'` or `'approved'`), `PaymentModal.tsx` (358 lines) enables vendor disbursement across two payment rails (**Figure 6.1**):

```mermaid
flowchart TD
    PayBtn(["User clicks Pay Now in DecisionPanel / RunHistory / ErpExplorer"]) --> Modal["PaymentModal opens with prefilled Vendor Bank/UPI metadata"]
    Modal --> Choice{"Settlement Rail?"}
    Choice -->|"UPI QR"| UpiForm["Construct upi://pay?pa=...&pn=...&am=...&cu=INR&tn=inv#"]
    UpiForm --> QR["Render live SVG QR via qrcode.react (size=144, level=M)"]
    QR --> ConfirmUPI["User scans QR + optional 12-digit UTR -> POST /api/ledger/{id}/pay"]
    ConfirmUPI --> AtomicUPI["Atomic SQL UPDATE status='paid' WHERE LOWER(status) != 'paid'"]

    Choice -->|"Razorpay (if configured)"| OrderAPI["POST /api/ledger/{id}/razorpay/order"]
    OrderAPI --> RzpAPI["Backend calls api.razorpay.com/v1/orders with org keys"]
    RzpAPI --> CheckoutJS["Frontend loads checkout.razorpay.com/v1/checkout.js & opens modal"]
    CheckoutJS --> VerifyAPI["Handler posts order_id, payment_id, signature -> /razorpay/verify"]
    VerifyAPI --> HMAC["Backend verifies HMAC-SHA256(key_secret, order_id|payment_id)"]
    HMAC -->|"Valid"| AtomicRzp["Atomic SQL UPDATE status='paid' + Paid Receipt"]
    HMAC -->|"Invalid"| RejectPay(["HTTP 400 HMAC Check Failed"])
```
**Figure 6.1: Dual-Rail Settlement Flow (UPI QR & Razorpay HMAC Verification)**

Notably, in `SettingsModal.tsx` (lines 317–325), the Razorpay Key Secret input intentionally uses `type="text"` styled with `WebkitTextSecurity: 'disc'` alongside `autoComplete="off"`, `data-lpignore="true"`, and `data-1p-ignore="true"` (committed in `32e2920` and `d58e95f`) so browsers do not erroneously prompt to save API secrets as user login passwords while keeping secrets masked by default with a show/hide eye toggle.

---

## CHAPTER 7: SECURITY ANALYSIS & MULTI-TENANT ISOLATION

### 7.1 Stateless HS256 JWT & PBKDF2-HMAC-SHA256 Authentication

Rather than pulling external cryptographic dependencies that can introduce version friction in lightweight containers, `api/auth.py` (102 lines) implements stateless authentication directly atop Python's standard `hmac`, `hashlib`, `base64`, and `os.urandom` primitives:

- **Password Storage (`hash_password`, `verify_password`):** Generates a cryptographically random 16-byte salt (`os.urandom(16)`) per user and derives a 256-bit key using **PBKDF2-HMAC-SHA256 with `120,000` iterations**, stored in the structured format `pbkdf2_sha256$<salt_b64>$<dk_b64>`. Verification recomputes the derived key and compares digests in constant time via `hmac.compare_digest()` to prevent timing side-channel attacks.
- **HS256 JSON Web Tokens (`create_jwt`, `decode_jwt`):** Encodes standard `{"alg": "HS256", "typ": "JWT"}` headers and claims (`user_id`, `email`, `name`, `org_id`, `org_name`, `mode`, optional `picture`, `iat`, `exp` defaulting to `24` hours) using unpadded URL-safe Base64 (`_b64url_encode`). `decode_jwt()` enforces 3-segment structure, recomputes the HMAC-SHA256 signature over `header.payload`, compares signatures using `hmac.compare_digest()`, and rejects expired tokens (`exp < time.time()`).
- **Cookie & Header Extraction (`_issue_auth_cookie`, `_get_auth_context`):** `_issue_auth_cookie()` stores the signed token inside an `HttpOnly` cookie (`afc_jwt`, `samesite="lax"`, `max_age=86400`), preventing client-side JavaScript XSS access to the token. `_get_auth_context()` also accepts `Authorization: Bearer <token>` headers for programmatic API clients.

### 7.2 Google Identity Services OAuth 2.0 Verification

`LoginView.tsx` dynamically loads `https://accounts.google.com/gsi/client` whenever `/api/health` advertises a configured `google_client_id`. Upon user consent, Google returns an ID token (`credential`) posted to `POST /api/auth/google`. On the backend, `verify_google_id_token()` (`api/auth.py`, lines 76–102):
1. Validates that `GOOGLE_CLIENT_ID` is configured on the server (`401` if unset).
2. Calls Google's token verification endpoint (`https://oauth2.googleapis.com/tokeninfo?id_token=...`, timeout `8.0s`).
3. Rejects any token whose `aud` claim does not strictly match `GOOGLE_CLIENT_ID`, preventing confused-deputy token reuse from third-party Google OAuth apps.
4. Requires `email_verified` to be `True` or `"true"`, blocking unverified email spoofing.
5. Provisions a new isolated organization (`slug = <name>-<6 hex>`) and `'admin'` user (`auth_provider = 'google'`, `password_hash = NULL`) on first login, then issues a signed `afc_jwt` session cookie.

### 7.3 Per-Organization Razorpay Keys & HMAC-SHA256 Signature Verification

In a multi-tenant AP platform, payment credentials must never leak across organizations. `api/server.py` (lines 1796–2064) implements strict tenant-scoped Razorpay isolation and cryptographic payment verification:

- **Strict Per-Org Credential Lookup (`_get_org_razorpay_keys`):** Queries `SELECT razorpay_key_id, razorpay_key_secret FROM organizations WHERE id = ?`. Environment-level `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` fallback is permitted **exclusively when `int(org_id) == 1`** (the Demo sandbox). Any organization with `org_id > 1` must configure its own credentials via `POST /api/org/razorpay`, or `/api/ledger/{id}/razorpay/order` fails closed with HTTP `503`. `GET /api/org/razorpay` exposes `key_id` and boolean `configured` status while never returning `razorpay_key_secret` to the browser.
- **Server-Side Order Creation:** `POST /api/ledger/{ledger_id}/razorpay/order` verifies `WHERE id = ? AND org_id = ?`, rejects `paid` or `rejected` rows, computes subunits server-side (`max(100, int(round(amount * 100)))`), and creates an authentic Razorpay order via `https://api.razorpay.com/v1/orders`, embedding `ledger_id`, `org_id`, and `invoice_number` in Razorpay `notes`.
- **HMAC-SHA256 Checkout & Webhook Verification:** Upon payment completion, `POST /api/ledger/{ledger_id}/razorpay/verify` computes:
  $$\text{expected\_sig} = \text{HMAC-SHA256}\big(\text{key\_secret},\ \texttt{"\{razorpay\_order\_id\}|\{razorpay\_payment\_id\}"}\big)$$
  and validates equality via `hmac.compare_digest()`. Separately, `POST /api/webhooks/razorpay` reads the raw HTTP request bytes and verifies `X-Razorpay-Signature` with `hmac.compare_digest()` before settling `payment.captured` events.
- **Atomic Double-Payment Prevention (`_mark_ledger_paid_atomic`):** Both Razorpay and UPI settlement paths execute `UPDATE ledger SET status = 'paid', notes = ? WHERE id = ? AND org_id = ? AND LOWER(status) != 'paid'`, checking `cur.rowcount == 0` to return HTTP `409 Conflict` on concurrent payment attempts.

### 7.4 Row-Level `org_id` Isolation, Filesystem & Supabase Storage Isolation

Tenant isolation spans four architectural planes simultaneously:

1. **Thread/Async Request Context (`tools/database.py`):** `CURRENT_ORG_ID` is implemented as a Python `contextvars.ContextVar("current_org_id", default=1)`. Every worker thread (`_execute_run_worker`, `_execute_batch_worker`) and synchronous resolver (`_resolve_batch_item_decision`) calls `set_current_org_id(org_id)` immediately on entry, guaranteeing thread-safe isolation across concurrent requests.
2. **Database Row Scoping:** All ERP reads/writes (`_query_table`, `create_vendor`, `update_vendor_status`, `create_purchase_order`, `get_erp_state`, `check_duplicate`, `insert_ledger_entry`, `pay_ledger_entry`) filter explicitly by `org_id = ?`. Similarly, `list_batches()`, `get_batch()`, `decide_batch_item()`, and `approve_all_batch_items()` verify `int(batch.get("org_id", 1)) == org_id` before exposing or mutating any batch item.
3. **Filesystem Path-Traversal Sandboxing (`api/server.py` & `tools/invoice_reader.py`):** Tenant `org_id > 1` files are partitioned into `invoices/org_{org_id}/` rather than the shared Demo `invoices/` directory. Both `_safe_invoice_path()` and `read_invoice()` strip directory components or resolve symlinks (`Path.resolve(strict=True)`), verify `resolved_path.relative_to(invoice_root)` (blocking `../.env` traversal, verified by `test_13`), and enforce the six-extension allowlist (`.pdf`, `.json`, `.png`, `.jpg`, `.jpeg`, `.webp`).
4. **Supabase Object Storage & Demo-Only Safeguards (`tools/supabase_storage.py`, `api/server.py`):** Tenant uploads for `org_id > 1` are prefixed under `org_{org_id}/{basename}` inside the private Supabase `invoices` bucket. Destructive reset (`POST /api/erp/reset`) and workspace rename (`POST /api/auth/organization`) enforce strict `org_id` boundaries (`403` if non-Demo resets are attempted; `403` if Demo workspace name modification is attempted).

### 7.5 Threat Model & Code-Audited Hardening Observations

Table 7.1 summarizes the primary security controls verified in the codebase, while Table 7.2 candidly documents specific defense-in-depth hardening opportunities identified during source-code audit of `api/auth.py`, `api/server.py`, `tools/database.py`, and `tools/approval.py`.

**Table 7.1: Cryptographic & Tenant Isolation Security Controls Matrix**

| Threat Vector | Implemented Mitigation | Enforcing Module(s) | Verification Status |
|:---|:---|:---|:---:|
| **Credential Brute-Force / Rainbow Tables** | PBKDF2-HMAC-SHA256 (`120,000` rounds) + 16-byte random salt + `hmac.compare_digest` | `api/auth.py` | Verified in code & `test_18` |
| **Session Forgery / XSS Token Theft** | HS256 JWT (`iat`, `exp`) inside `HttpOnly`, `SameSite=Lax` cookie (`afc_jwt`) | `api/auth.py`, `api/server.py` | Verified in code & `test_18` |
| **Path Traversal (`../.env` Leak)** | `Path.resolve()` + `.relative_to(invoice_root)` + 6-extension allowlist | `tools/invoice_reader.py`, `api/server.py` | **Verified by `test_13`** |
| **Cross-Tenant Data / File Access** | `ContextVar` `org_id`, `WHERE org_id = ?`, partitioned `invoices/org_{id}/` & Supabase prefix | `tools/database.py`, `api/server.py`, `tools/supabase_storage.py` | **Verified by `test_18`** |
| **Forged Payment Confirmation** | Server-side Razorpay order creation + constant-time `HMAC-SHA256` signature verification | `api/server.py` (`razorpay/verify`, `webhooks/razorpay`) | Verified in code |
| **Concurrent Double Ledger / Double Pay** | `BEGIN IMMEDIATE`, `idx_ledger_vendor_invoice_unique`, `WHERE LOWER(status) != 'paid'` | `tools/ledger.py`, `company_system/schema.sql`, `api/server.py` | **Verified by `test_14`** |
| **Prompt-Injected Approval Bypass** | Server-side `consume_approval()` single-use 600s grant backed by `approval_events` DB write | `tools/approval.py`, `tools/ledger.py` | **Verified by `test_5`, `test_15`** |
| **LLM SQL Injection / Destructive DDL** | `query_database()` enforces `^SELECT\b` regex guard before execution | `tools/database.py` | Verified in code |

**Table 7.2: Code-Audited Hardening Observations & Remediation Priorities**

| Observation (Grounded in Code) | Location | Risk Impact | Recommended Production Hardening |
|:---|:---|:---|:---|
| Default `_JWT_SECRET` fallback string (`"afc-local-dev-jwt-secret-change-in-prod"`) | `api/auth.py:11` | Medium (if `JWT_SECRET` env var is omitted in prod) | Fail startup when `DATABASE_URL` or production flag is set and `JWT_SECRET` is unset/default. |
| `razorpay_key_secret` stored plaintext in `organizations` table | `api/server.py:1886` | Medium (DB snapshot exposure) | Encrypt `razorpay_key_secret` at rest using AES-GCM / Fernet envelope encryption keyed by an env secret. |
| `approval_events` insert omits `org_id` column (uses schema `DEFAULT 1`) | `tools/approval.py:42` | Medium (cross-org audit attribution in `org_id > 1`) | Add `org_id` (`get_current_org_id()`) explicitly to `INSERT INTO approval_events`. |
| `query_database()` checks `^SELECT\b` without rewriting SQL for `org_id` | `tools/database.py:40` | Medium (in `react` mode if LLM generates custom SQL omitting `org_id`) | Enforce PostgreSQL Row-Level Security (RLS) or wrap/validate SQL AST predicates by `org_id`. |
| Unauthenticated requests default to Demo `org_id = 1`; CORS `allow_origins=["*"]` + `allow_credentials=True`; cookie lacks `Secure` flag | `api/server.py:64,170,183` | Low–Medium (deliberate Demo convenience; CSRF/transport tightening) | Restrict CORS origins via env var, set `secure=True` behind TLS, and optionally require explicit Demo auth cookie. |
| `razorpay_webhook` reads global env secret rather than org-specific secret | `api/server.py:2035` | Low (single global webhook secret) | Look up org webhook secret or configure distinct webhook secret per deployment. |

---

## CHAPTER 8: DEPLOYMENT ARCHITECTURE (RENDER & SUPABASE) AND VERIFICATION RESULTS

### 8.1 Multi-Stage Docker Build & Render Deployment Blueprint

Production packaging is defined via a two-stage `Dockerfile` (23 lines) and a Render Infrastructure-as-Code blueprint (`render.yaml`, 13 lines):

- **Stage 1 (`node:22-slim` AS `frontend-builder`):** Copies `frontend/package*.json`, runs `npm ci` for deterministic dependency installation, copies `frontend/`, and executes `npm run build` (`tsc -b && vite build`) to produce optimized static assets in `/app/frontend/dist`.
- **Stage 2 (`python:3.12-slim` Runtime):** Sets `PYTHONDONTWRITEBYTECODE=1` and `PYTHONUNBUFFERED=1`, installs Python dependencies from `requirements.txt` with `--no-cache-dir`, copies the backend codebase, and copies the compiled `frontend/dist` bundle from Stage 1. The container exposes port `8000` and launches `uvicorn api.server:app --host 0.0.0.0 --port ${PORT:-8000}` so FastAPI serves both `/api/*` endpoints and the React SPA from a **single origin URL** (eliminating cross-origin cookie friction in production).
- **Render Blueprint (`render.yaml`):** Declares a `web` service (`name: autonomous-finance-clerk`, `runtime: docker`, `plan: free`, `healthCheckPath: /api/health`) pre-configuring `MODEL_NAME=gemini/gemini-3.8-flash`, `APPROVAL_THRESHOLD=1000.00`, and secret placeholder `GEMINI_API_KEY` (`sync: false`).

### 8.2 Supabase PostgreSQL Connection Pooling & Object Storage Integration

When deployed on stateless or ephemeral-disk PaaS containers such as Render, local SQLite files and container `invoices/` directories reset across container restarts. **Figure 8.1** depicts the production cloud topology pairing Render with Supabase PostgreSQL and Supabase Storage.

```mermaid
flowchart LR
    Browser["User Browser (HTTPS / SSE / Razorpay JS)"] -->|"Single Origin HTTPS"| Render["Render Docker Container (python:3.12-slim + uvicorn)"]
    subgraph Container["Container Runtime"]
        FastAPI["FastAPI + Compiled React SPA (frontend/dist)"]
        LocalCache["Ephemeral Cache (invoices/org_N/)"]
        Pool["PgConnectionWrapper (_PG_POOL LifoQueue maxsize=6)"]
    end
    Render --> FastAPI
    FastAPI --> Pool
    FastAPI --> LocalCache
    Pool -->|"psycopg TLS (DATABASE_URL)"| SupaPG[("Supabase PostgreSQL (ERP, Ledger, Batch Runs)")]
    LocalCache -->|"httpx REST Storage v1 API"| SupaBucket[("Supabase Storage Bucket: invoices/org_N/")]
    FastAPI -->|"LiteLLM HTTPS"| Providers["Groq / Gemini / OpenAI / Anthropic / Google TokenInfo / Razorpay"]
```
**Figure 8.1: Render Container Runtime & Supabase Cloud Deployment Topology**

- **Database Persistence (`company_system/db_adapter.py`):** Setting `DATABASE_URL` switches `is_postgres()` to `True`, pooling up to `6` `psycopg` connections in `_PG_POOL` and translating SQLite syntax and `PRAGMA` inspection queries transparently into PostgreSQL.
- **Persistent Invoice File Storage (`tools/supabase_storage.py`):** Configuring `SUPABASE_URL` and `SUPABASE_SECRET_KEY` activates persistent object storage for all organizations (`org_id > 1`). Uploads write through to both local cache and `POST /storage/v1/object/invoices/org_{org_id}/{filename}` (`x-upsert: true`), while agent discovery (`search_invoices`) and document previews (`get_invoice_file`, `get_invoice_thumbnail`, `read_invoice`) automatically hydrate missing local files via `sync_org_invoices_to_local()` and `ensure_local_org_invoice()`.

### 8.3 Automated Test Suite Architecture (`tests/conftest.py` & `test_all_scenarios.py`)

Automated verification resides in `tests/conftest.py` (22 lines) and `tests/test_all_scenarios.py` (465 lines), comprising **18 end-to-end and unit scenario tests**. To ensure deterministic, hermetic, zero-cost CI execution without relying on live external LLM quotas, `tests/conftest.py` defines an `autouse` fixture (`clean_database`):
1. Monkeypatches `AutonomousAgent._check_api_credentials` to return `False`, forcing fast offline deterministic execution unless an individual test explicitly overrides it (`test_11`, `test_12`, `test_16`).
2. Calls `reset_database(config.DB_PATH)` before every test so each scenario begins from an identical clean seed state.

### 8.4 Observed Verification Results & Test Scope Analysis

Following inspection of the codebase, the complete test suite was executed locally against SQLite (`DATABASE_URL="" .venv/bin/pytest tests/ -v`, preserving and restoring the local `company_system/company.db` before and after execution). All **18 out of 18 tests passed** in **34.54 seconds** (`18 passed, 13 warnings in 34.54s`, where the 13 warnings originated solely from Pydantic `ReadOnly` `TypedDict` schema warnings inside third-party LiteLLM types). Table 8.1 documents every verified test case.

**Table 8.1: Automated Test Execution Results (`pytest tests/ -v`, 18/18 Passing)**

| Test ID & Function Name | Scenario & Assertions Verified | Observed Status |
|:---|:---|:---:|
| `test_1_happy_path_with_approval` | Acme JSON (`INV-2024-0042`, `$4,250.00 > $1,000`) invokes approval callback, posts `pending` ledger row, passes `OutcomeVerifier`. | **PASSED** |
| `test_2_auto_approval_under_threshold` | Globex JSON (`INV-2024-0078`, `$802.50 <= $1,000`) auto-approves without firing approval callback and persists ledger row. | **PASSED** |
| `test_3_duplicate_detection_blocked` | `duplicate_invoice.json` (`INV-2024-0035`) halts with `DUPLICATE_BLOCKED`, `safe_halt=True`, leaving `ledger` row count unchanged. | **PASSED** |
| `test_4_malformed_invoice_handled_safely` | `malformed_invoice.json` (missing `total_amount`) halts with `MALFORMED_BLOCKED`, `safe_halt=True`, zero DB pollution. | **PASSED** |
| `test_5_user_denies_approval` | Denying approval callback halts safely with `APPROVAL_REJECTED` and creates no `INV-2024-0042` ledger entry. | **PASSED** |
| `test_6_fuzzy_vendor_matching` | `fuzzy_vendor_invoice.json` (`"Acme Corporation"`, `INV-2024-0099`, `$727.60`) resolves autonomously to `Acme Corp` (`vendor_id=1`). | **PASSED** |
| `test_7_outcome_verification_catches_discrepancy` | `OutcomeVerifier.audit_ledger_entry(999999)` detects nonexistent row (`verified=False`, `"not found"`). | **PASSED** |
| `test_8_generalization_analytical_query` | Natural-language analytical question (`"How many pending invoices..."`) runs read-only SQL query and summarizes result. | **PASSED** |
| `test_9_invoice_listing_is_a_verified_read_only_task` | `"List the available invoices"` passes `invoice_search_verified=True` without ledger writes (`llm_decisions=0`). | **PASSED** |
| `test_10_processing_task_is_not_verified_by_invoice_search_alone` | `OutcomeVerifier.verify_execution()` rejects write-intent task when `query_database` failed (`"no such column: vendor_id"`). | **PASSED** |
| `test_11_rate_limit_retry_honors_provider_wait_time` | Mocked Groq `RateLimitError("try again in 1.5975s")` retries once after `ceil` wait `[2]`s and succeeds. | **PASSED** |
| `test_12_run_reports_when_llm_made_the_decisions` | Mocked `_llm_step` verifies `reasoning` metadata accurately distinguishes `source="LLM"` (`llm_decisions=2`, `fallback_decisions=0`). | **PASSED** |
| `test_13_invoice_reader_blocks_paths_outside_invoice_directory` | `read_invoice("../.env")` returns `success=False`, `blocked=True`, revealing zero secret contents (`GROQ_API_KEY`). | **PASSED** |
| `test_14_simultaneous_duplicate_inserts_create_one_ledger_row` | `Barrier(2)` concurrent `ThreadPoolExecutor` inserts of `INV-RACE-0001` & `inv-race-0001` yield exactly 1 success, 1 duplicate block, 1 DB row. | **PASSED** |
| `test_15_ledger_write_enforces_amount_vendor_and_purchase_order_rules` | `insert_ledger_entry` blocks negative amount (`-1.00`), wrong-vendor PO, PO budget overrun (`$9,000`), and blacklisted vendor (`count == 0`). | **PASSED** |
| `test_16_hybrid_mode_uses_single_intent_call_and_tracks_tokens` | Mocked Hybrid mode executes exactly `1` LiteLLM call (`110` in + `25` out = `135` total tokens) and verifies analytical query. | **PASSED** |
| `test_17_batch_queue_non_blocking_park_and_resume` | `TestClient` batch run parks Acme (`$4,250`) as `WAITING_FOR_APPROVAL` while Globex (`$802.50`) reaches `COMPLETED` and duplicate reaches `DUPLICATE_BLOCKED`; subsequent `decide` posts Acme lock-free. | **PASSED** |
| `test_18_multi_tenant_jwt_auth_and_erp_crud` | `TestClient` `/api/auth/signup` creates isolated `org_id > 1` with empty ERP, creates vendor + PO, and toggles vendor status (`suspended` -> `active`). | **PASSED** |

**Test Scope Note:** In accordance with `tests/conftest.py`, external LLM API calls (`litellm.completion`) are mocked or bypassed in automated tests, and the verified run executed against the local SQLite engine (`DATABASE_URL=""`). Multi-tenant PostgreSQL pooling (`psycopg`), Google OAuth `/tokeninfo`, Whisper transcription, Supabase Storage REST syncing, and live Razorpay `/v1/orders` API calls were validated through static architectural verification and endpoint contract analysis alongside the live test suite.

---

## CHAPTER 9: CONCLUSION & FUTURE SCOPE

### 9.1 Project Summary & Key Technical Contributions

The **Autonomous Finance Clerk** demonstrates that enterprise financial automation does not require sacrificing deterministic correctness for natural-language intelligence. By synthesizing an **Intentional Hybrid Pipeline** (`AGENT_MODE=hybrid`) with boundary-enforced SQLite/PostgreSQL invariants, multimodal document parsing, non-blocking Park & Resume batch queues, and multi-tenant payment settlement, the system achieves high reliability across the entire Accounts Payable lifecycle. Key verified contributions include:

1. **Token-Efficient Hybrid Reasoning:** Reducing multi-turn ReAct tool-calling overhead to a single schema-free intent extraction call (`_parse_intent_llm`) backed by automatic `429` cooldown backoff and a deterministic fallback engine.
2. **Multimodal Document Resilience:** Seamlessly handling JSON fixtures, structured digital PDFs (`pdfplumber`/`pypdf` + regex), unstructured text PDFs (LLM extraction), scanned PDFs (`pymupdf` Vision PNG / `RapidOCR`), and mobile camera images.
3. **Zero-Trust Accounting Guardrails & Closed-Loop Auditing:** Enforcing `Decimal` positivity, TTL-bound human approval tokens, `BEGIN IMMEDIATE` serialization, PO remaining-budget arithmetic, composite unique indexes, and independent `OutcomeVerifier` database audits.
4. **Lock-Free Non-Blocking Batch Throughput:** Eliminating head-of-line blocking through `WAITING_FOR_APPROVAL` item parking, lock separation between `_RUN_LOCK` and `_BATCH_LOCK`, and persistent `batch_runs` snapshots.
5. **Production Multi-Tenancy & Dual-Rail Settlement:** Isolating organizations (`org_id`) across HS256 JWT / Google OAuth sessions, `ContextVar`-scoped SQL queries, sandboxed filesystems, private Supabase Storage buckets, live UPI QR generation, and HMAC-SHA256 verified Razorpay payouts.

### 9.2 Alignment with Industrial IoT & Cyber-Physical Enterprise Systems

From an **Industrial Internet of Things (IIoT)** perspective, the platform exemplifies how autonomous software agents integrate into automated industrial supply chains. Industrial facilities increasingly rely on automated inventory sensors, PLC/MES replenishment triggers, and fleet telemetry to initiate Purchase Orders; the Autonomous Finance Clerk closes the administrative loop by ingesting vendor bills against those POs, guarding against budget overruns or duplicate billing, streaming live stage telemetry over SSE, and authorizing verifiable digital settlement—all backed by an immutable audit trail.

### 9.3 Limitations & Roadmap for Future Enhancements

Based directly on the codebase evaluation in Chapters 4, 7, and 8, seven high-impact engineering enhancements are prioritized for future iterations:

1. **Envelope Encryption for Per-Organization Secrets:** Encrypt `organizations.razorpay_key_secret` at rest using authenticated symmetric encryption (e.g., `cryptography.fernet` or KMS-backed AES-GCM) prior to database persistence, and add per-org webhook secret configuration.
2. **PostgreSQL Row-Level Security (RLS) & Explicit `org_id` Audit Tagging:** Enforce tenant policies directly at the PostgreSQL engine layer for `query_database` custom queries and pass `get_current_org_id()` explicitly when inserting into `approval_events` (`tools/approval.py`) and `batch_runs` (`api/server.py`).
3. **Production Auth & Transport Hardening:** Fail container startup if `JWT_SECRET` remains on its development default in production, enable `Secure` cookie attributes under HTTPS, verify Google ID tokens locally via Google's rotating JWKS public keys to eliminate `/tokeninfo` network round-trips, and scope `CORSMiddleware` `allow_origins` via environment configuration.
4. **Batch Queue SSE Streaming:** Replace the `1200ms` client polling loop in `BatchQueuePanel.tsx` with a dedicated `/api/batch/{batch_id}/stream` Server-Sent Events endpoint matching the live run console.
5. **Multi-Currency FX Normalization & Tax Compliance Engine:** Currently `insert_ledger_entry` records `amount` and `currency` verbatim while `APPROVAL_THRESHOLD` and PO budgets compare numeric amounts directly (with `PaymentModal` allowing manual INR override for USD invoices). Adding a live FX rate oracle and Indian GST/TDS tax validation rules will enable seamless cross-currency PO reconciliation.
6. **Granular Role-Based Access Control (RBAC):** Extend `users.role` beyond the default `'admin'` role to enforce Maker-Checker separation (e.g., `ap_clerk` submits batches, `finance_manager` approves `> $1,000`, `treasury_approver` triggers Razorpay payouts).
7. **IIoT Three-Way Matching (PO + Goods Receipt Note + Invoice):** Integrate edge warehouse barcode/RFID/weight-sensor Goods Receipt Note (GRN) confirmation streams directly into `tools/ledger.py` so high-value industrial invoices are verified not only against PO budgets, but also against physical quantity received on the shop floor.

---

*End of Academic Project Evaluation Report — Generated directly from source verification of `/Users/Binit/Desktop/Projects/autonomous-finance-clerk`.*
