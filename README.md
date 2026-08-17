# Secure Message Box 🛡️⚡

[![CI Test Suite](https://img.shields.io/badge/tests-29%20passed-00E676.svg?style=flat-square&logo=pytest&logoColor=white)]()
[![FastAPI](https://img.shields.io/badge/FastAPI-0.111.0-009688.svg?style=flat-square&logo=fastapi&logoColor=white)]()
[![React](https://img.shields.io/badge/React-19.0-61DAFB.svg?style=flat-square&logo=react&logoColor=black)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6.svg?style=flat-square&logo=typescript&logoColor=white)]()
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1.svg?style=flat-square&logo=postgresql&logoColor=white)]()
[![Redis](https://img.shields.io/badge/Redis-7-DC382D.svg?style=flat-square&logo=redis&logoColor=white)]()
[![AES-GCM-256](https://img.shields.io/badge/encryption-AES--256--GCM-7C4DFF.svg?style=flat-square)]()
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)]()

**Secure Message Box** is an enterprise-grade secure messaging and cryptographic access governance gateway. It allows users to send zero-knowledge encrypted messages with configurable lifetimes, race-condition-immune view limits, sender revocation, recipient passcode verification, and real-time AI sensitive credential detection.

---

## 📸 Interface Preview

### 1. Unified Security Messaging Workspace
High-assurance messaging hub featuring active session monitoring, direct messages, real-time WebSocket connection state, and live security metrics.

![Workspace Home](docs/screenshots/dashboard_workspace.png)

---

### 2. Live AI Sensitivity Detection & Advisory
Detects passwords, API keys, bank credentials, CVV/CVC codes, government IDs, and company confidential data in real-time as you type, offering 1-click policy application.

![AI Sensitivity Analysis](docs/screenshots/compose_sensitive_detection.png)

---

### 3. Granular Access Control & Policy Governance
Configure atomic View Limits (View Once self-destruct), automatic burn TTLs (1 hour to 7 days), 6-digit OTP passcode gates, and scheduled future delivery.

![Access Control & Policy](docs/screenshots/compose_access_policy.png)

---

### 4. Vault Archive & Instant Sender Access Revocation
Manage sent payloads, track live view counts against limits, generate password-protected public share links, or immediately revoke access before a message is read.

![Vault Archive](docs/screenshots/sent_vault_archive.png)

---

### 5. Cryptographic Security Activity & Audit Timeline
Immutable audit logging tracking every login event, view receipt, OTP challenge, message creation, and access revocation.

![Security Audit Log](docs/screenshots/security_audit_log.png)

---

## 🌟 Key Capabilities

- 🔒 **At-Rest Authenticated Cryptography (AES-256-GCM)**: All message payloads and file attachments are encrypted with AES-256-GCM using standard `cryptography` primitives before persisting to disk or PostgreSQL.
- 👁 **Atomic View-Once Enforcement (Race-Condition Immune)**: View limits are enforced directly at the database layer using atomic compare-and-swap (CAS) queries. Multiple concurrent readers cannot bypass the 1-view limit.
- 🤖 **Contextual AI Sensitivity Analysis**: Scans message drafts for API keys, passwords, bank account & routing numbers, SSNs, CVV codes, and classified trade secrets without sending data off-device (100% offline heuristic engine + optional LLM integration).
- 🔐 **Cryptographic Recipient OTP Verification**: Temporary 6-digit one-time passcodes generated and verified in Redis with a 5-minute TTL, 5-attempt brute-force protection, and access ticket issuance.
- ⏱ **Automated TTL Expiration & Self-Destruction**: Background scheduler worker sweeps expired messages and wipes sensitive payload references.
- ⚡ **Real-Time WebSockets via Redis Pub/Sub**: Live notifications for incoming messages, view receipts, and sender revocations across distributed workers.
- 📎 **Encrypted File Attachments**: Multi-file encrypted attachments with streaming downloads.
- 🛡️ **Suspicious Access & Anomaly Detection**: Monitors and flags brute-force logins, repeated OTP failures, and unauthorized link probing.

---

## 🏗️ System Architecture

```mermaid
graph TD
    subgraph Client Layer
        Browser[React + TypeScript + Vite + Tailwind Client]
    end

    subgraph Microservices Mesh
        MainAPI[FastAPI Main Gateway :8000]
        AIService[FastAPI AI Sensitivity Service :8001]
    end

    subgraph Data & Storage Layer
        Postgres[(PostgreSQL 16 Database)]
        Redis[(Redis 7 Cache, OTP & Pub/Sub)]
        Storage[(AES-256-GCM Encrypted Files)]
    end

    Browser <--> |HTTPS / REST API| MainAPI
    Browser <--> |WebSocket /ws| MainAPI
    MainAPI <--> |HTTP /analyze| AIService
    MainAPI <--> |SQLAlchemy 2.0 Async| Postgres
    MainAPI <--> |OTP & Event Bus| Redis
    MainAPI <--> |Encrypted Blobs| Storage
```

---

## 📁 Repository Structure

```text
secure_message/
├── docker-compose.yml              # Multi-container orchestration (API, AI, DB, Redis, UI)
├── .env.example                    # Environment variable configuration template
├── docs/                           # Documentation & screenshots
│   └── screenshots/
├── backend/                        # FastAPI Main Application
│   ├── app/
│   │   ├── main.py                 # Application lifecycle, CORS, & error handlers
│   │   ├── config.py               # Pydantic Settings
│   │   ├── database.py             # Async SQLAlchemy engine
│   │   ├── redis_client.py         # Redis client, OTP, rate-limiting & PubSub
│   │   ├── auth/                   # Argon2id, JWT tokens & session routers
│   │   ├── messages/               # Message lifecycle & atomic view logic
│   │   ├── share/                  # Public share link management
│   │   ├── attachments/            # AES-GCM encrypted file upload & streaming
│   │   ├── security/               # Audit logger & suspicious access detector
│   │   ├── ai/                     # AI microservice proxy & fallback scanner
│   │   ├── websocket/              # WebSocket manager & Redis listener
│   │   ├── jobs/                   # Expiration & scheduled delivery worker
│   │   └── models/                 # SQLAlchemy 2.0 ORM schemas
│   └── tests/                      # Pytest backend test suite (18 tests)
├── ai-service/                     # AI Sensitivity Microservice
│   ├── app/
│   │   ├── main.py                 # AI service endpoint
│   │   ├── analyzer.py             # Heuristic & LLM hybrid analyzer
│   │   ├── patterns.py             # Regex & Shannon entropy scanners
│   │   └── schemas.py              # Pydantic data schemas
│   └── tests/                      # Pytest AI test suite (11 tests)
└── frontend/                       # React 19 + TypeScript + Vite SPA
    ├── src/
    │   ├── api/                    # Axios API client bindings
    │   ├── components/             # Reusable UI & OTPModal components
    │   ├── context/                # Auth & WebSocket context providers
    │   ├── layouts/                # MainLayout & SideNav navigation
    │   └── pages/                  # Dashboard, Compose, Sent, Activity, Sessions
    └── package.json
```

---

## 🚀 Quick Start (Docker Compose)

The fastest way to spin up the complete application stack is using Docker Compose:

### 1. Clone the repository
```bash
git clone https://github.com/your-username/secure_message.git
cd secure_message
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```

### 3. Launch Services
```bash
docker compose up -d --build
```

### 4. Access the Application
- **Frontend Application**: `http://localhost:3000`
- **Main API Documentation (Swagger)**: `http://localhost:8000/docs`
- **AI Microservice**: `http://localhost:8001/docs`

---

## 💻 Local Development Setup

If running without Docker:

### Prerequisites
- **Python**: 3.11+
- **Node.js**: 20+
- **PostgreSQL**: 16+
- **Redis**: 7+

### 1. Start PostgreSQL & Redis
Ensure PostgreSQL and Redis are running locally on their default ports (`5432` and `6379`).

### 2. Setup Python Backend & AI Service
```bash
# Create & activate virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r backend/requirements.txt
pip install -r ai-service/requirements.txt

# Run Database Migrations / Startup
PYTHONPATH=backend uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload &
PYTHONPATH=ai-service uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload &
```

### 3. Setup Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## 🧪 Running Automated Tests

The repository includes a comprehensive 29-test automated test suite covering authentication, cryptographic view limits, race condition concurrency, OTP brute force limits, and AI sensitivity detection.

```bash
# Run AI sensitivity test suite (11 tests)
PYTHONPATH=ai-service pytest ai-service/tests/ -v

# Run Backend security & messaging test suite (18 tests)
PYTHONPATH=backend pytest backend/tests/ -v

# Run Frontend production build check
cd frontend && npm run build
```

---

## 🔐 Cryptography & Security Specifications

| Layer | Technology / Standard | Purpose |
| :--- | :--- | :--- |
| **Payload Encryption** | AES-256-GCM (`cryptography`) | Authenticated symmetric encryption at rest |
| **Password Hashing** | Argon2id (`pwdlib`) | Memory-hard password hashing |
| **Session Security** | JWT (HS256) + Redis Blacklist | Stateless authentication with hardware session revocation |
| **One-Time Passcode** | Cryptographic `secrets.randbelow` | 6-digit OTP stored in Redis with 5-minute TTL & 5-attempt limit |
| **Concurrency Guard** | PostgreSQL Atomic CAS Updates | Race-condition-immune view-once consumption |
| **Share Tokens** | `secrets.token_urlsafe(32)` | High-entropy public access links |

---

## 📄 License

This project is open-source and licensed under the [MIT License](LICENSE).
