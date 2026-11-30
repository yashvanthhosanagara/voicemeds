# Project memory

## Product intent & audience

- **VoiceMeds**: voice-first health assistant for seniors (60+) living alone in India.
- Core goal: hands-free medication management, lab report understanding, and medicine reordering for low-tech users.
- Must run with **zero secret keys**; optional `OPENAI_API_KEY` only enhances lab summaries.

## Brand personality & voice

- Calm, simple, reassuring; plain-language health communication.
- Senior-friendly: extremely large fonts, one dominant mic button, minimal cognitive load.
- Family-inclusive: confirmation messages simulate reaching a son/daughter.

## Visual design & UX direction

- Mobile-first web frontend, plain HTML/JS (not the React/Vite template).
- Very large typography; single huge microphone button as the primary interaction.
- Language switcher persistently at top; all UI labels translated across 5 languages.
- Reminder cards with large "Taken" buttons; confirmation screens for orders.
- WhatsApp-style chat bubble for simulated family confirmations.
- Voice interaction via Web Speech API (recognition + synthesis); speech recognition requires Chromium + mic permission; synthesis and tap fallbacks work everywhere.
- Colors/layout not yet specified beyond functional sizing — favor high-contrast, accessible, non-cluttered UI.

## Decisions, constraints & rationale

- Backend: **Node.js + Express** with plain HTML/JS frontend, explicitly chosen over the default vite-react template per user request.
- Languages supported: hi-IN, kn-IN, ta-IN, mr-IN, en-IN; all labels translated for these 5.
- Flow 1 (Medicines): preloaded demo JSON list (name, dose, time, purpose, colour/shape); voice query "which tablet now?" speaks next dose; adherence logged via "Taken"; "Add medicine" form included.
- Flow 2 (Lab report): rule-based explainer flags sugar, HbA1c, cholesterol, BP, haemoglobin vs normal ranges; optional OpenAI enhancement with explicit "key not set" fallback message.
- Flow 3 (Reorder): mock pharmacy order; simulated WhatsApp-style confirmation to child.
- Delivery artifacts: Dockerfile, docker-compose.yml (`3000:3000`), `.env.example` with placeholders, README; minimum 400 lines original code; no default template pages.
- Each flow has its own API route; demo medicine data reset after API testing.

## Open questions & assumptions

- Exact medicine schema fields and normal-range thresholds assumed reasonable defaults; not yet validated against clinical standards.
- No persistent storage specified — adherence and orders likely in-memory/demo for prototype.
- Pharmacy integration is fully mocked; no real ordering or WhatsApp sending.
- PDF parsing implemented; robustness across varied lab report formats unverified.
- Actual visual color palette, typography tokens, and spacing scale not yet defined.