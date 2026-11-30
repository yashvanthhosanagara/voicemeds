const express = require('express');
const fs = require('fs');
const path = require('path');
const { chat, activeProvider } = require('../ai/ai-client');
const { offlineAnswer } = require('../ai/offline-kb');

const router = express.Router();
const DATA_FILE = path.join(__dirname, '..', 'data', 'medicines.json');

// Per-persona conversation memory, keyed by language+browser session.
// Keeps the last 12 turns so follow-up questions ("and what about women?")
// work naturally without any database.
const conversations = new Map();
const MAX_TURNS = 12;

function medicineContext() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    const now = new Date().toTimeString().slice(0, 5);
    const taken = data.adherence.filter((a) => a.status === 'taken').length;
    return data.medicines
      .map((m) => `- ${m.name}: ${m.dose} at ${m.time} for ${m.purpose || 'general health'}`)
      .join('\n') + `\n(Current time: ${now}. Doses logged taken today: ${taken})`;
  } catch {
    return '';
  }
}

// POST /api/chat { message, language, sessionId } -> { reply, provider }
// Open medical Q&A: answers ANY health question from the model's own broad
// knowledge (normal ranges, symptoms, diet, exercise, conditions), plus the
// user's medicine list for personalised context.
router.post('/', async (req, res) => {
  const message = String((req.body && req.body.message) || '').slice(0, 1000);
  if (!message.trim()) return res.status(400).json({ error: 'empty' });

  const language = String((req.body && req.body.language) || 'en-IN');
  const sessionId = String((req.body && req.body.sessionId) || 'default');
  const key = language + ':' + sessionId;

  // No AI key: answer from the offline knowledge base so common health
  // questions still get a real, safe answer instead of an apology.
  if (!activeProvider()) {
    const offline = offlineAnswer(message, language);
    if (offline) return res.json({ ok: true, reply: offline, provider: 'offline-kb' });
    return res.status(503).json({
      error: 'no-key',
      message: 'No AI key is set. Add a free GROQ_API_KEY or GEMINI_API_KEY to .env to unlock full answers.'
    });
  }

  if (!conversations.has(key)) {
    conversations.set(key, []);
  }
  const history = conversations.get(key);
  history.push({ role: 'user', content: message });

  const messages = [
    {
      role: 'system',
      content:
        'You are VoiceMeds, a kind and knowledgeable voice health companion for an elderly person (60+) living alone in India. ' +
        `Reply in the language matching this locale: ${language}. ` +
        'Answer ANY health or medical question the person asks — normal ranges for BP, sugar, pulse, weight; what symptoms mean; ' +
        'diet and food advice; exercise for seniors; what their medicines do; when to see a doctor. Use your own broad medical ' +
        'knowledge freely, like a well-informed family doctor who explains things simply. ' +
        'Keep answers under 4 short sentences, in very simple everyday words a 70-year-old can follow. ' +
        'You may share general healthy ranges and explain what values mean. ' +
        'Never prescribe new medicines or change doses. For emergencies say "please call your doctor or an ambulance right away". ' +
        "The person's current medicines and today's progress:\n" + medicineContext()
    },
    ...history.slice(-MAX_TURNS * 2)
  ];

  const result = await chat(messages, { maxTokens: 250, temperature: 0.7 });
  if (result.error) {
    history.pop(); // roll back so a failed turn isn't remembered
    return res.status(502).json({ error: result.error, message: 'AI request failed' });
  }

  history.push({ role: 'assistant', content: result.text.trim() });
  if (history.length > MAX_TURNS * 2) history.splice(0, history.length - MAX_TURNS * 2);

  res.json({ ok: true, reply: result.text.trim(), provider: activeProvider() });
});

module.exports = router;
