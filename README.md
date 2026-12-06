# HCRS · Human Cyber Risk Score (v2)

**Not just *how* risky. *What kind* of risk, and *how much damage*.**

HCRS is an explainable behavioural risk-scoring system. It blends three signals into a 0–100 score:
transparent rules (55%), deviation from a personal baseline (25%) and an Isolation Forest anomaly signal (20%).
Version 2 adds three things most behavioural risk scores don't have:

| New in v2 | What it does |
|---|---|
| **Threat-type diagnosis** | Classifies each alert as a *compromised account*, *insider exfiltration* or *careless behaviour*, with a different response playbook for each |
| **Damage potential (blast radius)** | Scores impact from privilege, data sensitivity and lateral reach, then ranks alerts by risk × impact on a 2-D matrix |
| **AI-era signals** | Shadow-AI use, sensitive pastes into chatbots, MFA-fatigue approvals and deepfake-call simulations |

It also includes a **baseline guard** (a frozen reference baseline that stops slow "train the baseline" drift),
**counterfactual explanations**, an **employee self-view**, **pseudonymisation with an audited identity reveal**,
a **fairness check** and a **live scenario lab**.

> Academic prototype on simulated data. A score is a prompt for human review, never proof of intent.

## Project structure

```
hcrs/
├── backend/                 FastAPI + scikit-learn
│   ├── app/
│   │   ├── data/            simulated organisation (personas, roles, attack scenarios)
│   │   ├── features/        raw events → per-user-per-day features
│   │   ├── scoring/         rules.py · baseline.py · anomaly.py
│   │   ├── diagnosis/       threat-type classifier
│   │   ├── impact/          blast radius, quadrant, priority
│   │   ├── evaluation/      metrics, ablation, weight search, fairness
│   │   ├── engine.py        runs the pipeline and answers queries
│   │   ├── store.py         SQLite: analyst feedback + audit log
│   │   └── main.py          REST API
│   └── tests/               pytest suite (24 tests)
├── frontend/                React + TypeScript + Vite + Tailwind + Framer Motion
│   └── src/{pages,components,lib}
└── render.yaml              backend deployment blueprint
```

## Run locally

Requires Python 3.11+ and Node 20+.

```bash
# backend
cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000      # API docs at http://localhost:8000/docs

# frontend (second terminal)
cd frontend
npm install
npm run dev                                    # http://localhost:5173 (proxies /api to :8000)
```

Run the tests: `cd backend && python -m pytest -q`

## Deploy (free tiers)

1. Push this folder to a GitHub repository.
2. **Backend on Render:** New → Blueprint → select the repo (it reads `render.yaml`). Note the URL, e.g. `https://hcrs-api.onrender.com`.
3. **Frontend on Vercel:** New Project → import the repo → Root Directory `frontend` → add the environment variable
   `VITE_API_URL=https://hcrs-api.onrender.com` → Deploy.
4. Back on Render, set `HCRS_CORS` to your Vercel URL (e.g. `https://hcrs.vercel.app`) to lock down cross-origin access.

Render's free plan sleeps after inactivity. Open the site about a minute before a demo so the API is awake.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/summary` | KPIs, trend, threat types, top priorities |
| GET | `/api/users` · `/api/users/{id}` | ranked list · full investigation (breakdown, reasons, diagnosis, impact, trend, what-if, events) |
| POST | `/api/users/{id}/reveal` | reveal real identity (reason required, audited) |
| GET | `/api/alerts` · POST `/api/alerts/{id}/feedback` | alert queue · analyst verdict |
| GET | `/api/matrix` · `/api/graph` | risk × impact points · access graph |
| GET | `/api/events/recent` | today's activity stream |
| GET/POST | `/api/scenarios` · `/api/simulate` · `/api/simulate/reset` | scenario lab |
| GET | `/api/evaluation` | metrics, ablation, weight search, guard test, fairness |
| GET | `/api/me/{id}` | employee self-view |
| GET | `/api/audit` · `/api/config` | audit log · weights, bands, rules |

## Method in one paragraph

44 simulated employees across 7 departments generate 30 days of sign-ins, MFA prompts, file access, downloads, USB,
external email, AI-tool use and security simulations. Ground-truth scenarios are injected: 3 account takeovers, 3 slow
insider exfiltrations, 4 careless users and 1 benign business traveller. Each user-day becomes 25 features.
18 rules fire reason codes; the baseline compares against a 14-day rolling personal baseline (peer group when history
is short), and the guard also compares against a frozen reference baseline; an Isolation Forest scores anomalies.
The weighted score is decayed over 7 days, banded (Low 0–29, Medium 30–59, High 60–100), diagnosed into a threat type
from rule and deviation evidence, and prioritised with the impact score.

## Team

Tarshit Yadav · Manya Arora · Suhani Saini · Arpit Dwivedi. B.Tech CSE (Cyber Security), UPES Dehradun.
