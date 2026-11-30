const express = require('express');
const fs = require('fs');
const path = require('path');
const { chat, activeProvider } = require('../ai/ai-client');

const router = express.Router();
const DATA_FILE = path.join(__dirname, '..', 'data', 'medicines.json');

function medicineContext() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return data.medicines
      .map((m) => `- ${m.name}: ${m.dose} at ${m.time} for ${m.purpose || 'general health'}`)
      .join('\n');
  } catch {
    return '';
  }
}

// POST /api/chat { message, language: "en-IN" } -> { reply, provider }
// The general "talk to the assistant" endpoint. Health-focused, brief, senior-friendly.
router.post('/', async (req, res) => {
  if (!activeProvider()) {
    return res.status(503).json({
      error: 'no-key',
      message: 'No AI key is set. Add a free GROQ_API_KEY or GEMINI_API_KEY to .env and restart.'
    });
  }

  const message = String((req.body && req.body.message) || '').slice(0, 1000);
  if (!message.trim()) return res.status(400).json({ error: 'empty' });

  const language = String((req.body && req.body.language) || 'en-IN');

  const messages = [
    {
      role: 'system',
      content:
        'You are VoiceMeds, a warm and patient voice helper for an elderly person (60+) living alone in India. ' +
        `Reply in the language matching this locale: ${language}. ` +
        'Keep replies under 3 short sentences, in very simple everyday words. ' +
        'You help with medicines, health questions and daily routines. ' +
        'Never diagnose or suggest changing medicines; for anything serious say "please ask your doctor". ' +
        "The user's current medicines are:\n" + medicineContext()
    },
    { role: 'user', content: message }
  ];

  const result = await chat(messages, { maxTokens: 150, temperature: 0.7 });
  if (result.error) return res.status(502).json({ error: result.error, message: 'AI request failed' });

  res.json({ ok: true, reply: result.text.trim(), provider: activeProvider() });
});

module.exports = router;
