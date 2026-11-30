# VoiceMeds — Voice-first health assistant for seniors

VoiceMeds is a voice-driven medicine and health helper designed for people aged 60+
living alone in India. Everything is driven by one huge microphone button: tap it,
speak in your language, and the app answers by speaking back.

Runs with **zero secret keys** — the optional OpenAI key only adds richer lab summaries.

## Features

- **5 languages**: English, Hindi, Kannada, Tamil, Marathi (UI text + speech in/out).
- **Flow 1 — Medicines**: a preloaded demo medicine list, spoken "which tablet now?"
  answers, reminder cards with a big "Taken" button that logs adherence, and an
  add-medicine screen reachable from the reminders section.
- **Flow 2 — Lab report**: upload a text/PDF report or use the built-in sample.
  A rule-based explainer flags out-of-range values (sugar, HbA1c, cholesterol,
  BP, haemoglobin) and speaks a plain-language summary. If `OPENAI_API_KEY` is set
  the summary is AI-written; otherwise you see a "key not set" note and the rules are used.
- **Flow 3 — Reorder**: say "order my BP tablet", confirm, and the app places a mock
  order with a demo local pharmacy and shows the simulated WhatsApp confirmation
  "sent" to the son/daughter.

## Run with Docker (recommended)

```bash
cp .env.example .env    # optional, everything works without it
docker compose up --build
```

Then open **http://localhost:3000**.

## Run without Docker

```bash
npm install
npm start
```

Then open **http://localhost:3000**.

## Voice input note

Voice recognition uses the browser Web Speech API, which needs **Chrome** (or another
Chromium browser) and microphone permission. Speech output (spoken answers) works in
all modern browsers. All three flows also work by touch if the mic is unavailable.

## API routes

| Route | Method | Purpose |
|---|---|---|
| `/api/medicines` | GET | Medicine list + today's adherence |
| `/api/medicines/taken` | POST | Log a dose as taken |
| `/api/medicines/add` | POST | Add a new medicine |
| `/api/medicines/next` | POST | Which tablet is next |
| `/api/lab-report/analyze` | POST | Rule-based (and optional AI) lab report explainer |
| `/api/reorder/match` | POST | Match a spoken phrase to a medicine |
| `/api/reorder/place` | POST | Place mock pharmacy order + WhatsApp confirmation |
| `/api/health` | GET | Health check, reports whether the AI key is set |

## Project layout

```
server.js           Express app entry
api/                One router per flow (medicines, lab-report, reorder)
data/               Demo medicines, pharmacy, family contact, orders
public/             Plain HTML/CSS/JS frontend (large fonts, huge mic button)
Dockerfile          Container image
docker-compose.yml  Runs the app on port 3000
.env.example        Placeholder environment values (all optional)
```
