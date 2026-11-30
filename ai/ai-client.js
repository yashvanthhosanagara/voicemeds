// Shared AI helper. Works with any free-tier key:
//   GROQ_API_KEY     -> Groq (free, OpenAI-compatible, very fast) — recommended
//   GEMINI_API_KEY   -> Google AI Studio (free tier available)
//   OPENAI_API_KEY   -> OpenAI (paid)
// If none is set, callers must fall back to rule-based behaviour.

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

function activeProvider() {
  if (process.env.GROQ_API_KEY) return 'groq';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return null;
}

const DEFAULT_MODEL = {
  groq: 'llama-3.3-70b-versatile',
  openai: 'gpt-4o-mini'
};

// messages: [{ role: 'system'|'user'|'assistant', content }]
// Returns { text } or { error }.
async function chat(messages, opts = {}) {
  const provider = activeProvider();
  if (!provider) return { error: 'no-key' };

  const maxTokens = opts.maxTokens || 400;
  try {
    if (provider === 'gemini') {
      const model = opts.model || 'gemini-2.0-flash';
      const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
      const contents = messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
      const res = await fetch(`${GEMINI_URL}/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          systemInstruction: system ? { parts: [{ text: system }] } : undefined,
          generationConfig: { maxOutputTokens: maxTokens }
        })
      });
      if (!res.ok) return { error: 'provider-' + res.status };
      const json = await res.json();
      const text = json.candidates && json.candidates[0] &&
        json.candidates[0].content && json.candidates[0].content.parts &&
        json.candidates[0].content.parts[0] && json.candidates[0].content.parts[0].text;
      return text ? { text } : { error: 'empty' };
    }

    // OpenAI-compatible (OpenAI and Groq)
    const url = provider === 'groq' ? GROQ_URL : 'https://api.openai.com/v1/chat/completions';
    const key = provider === 'groq' ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify({
        model: opts.model || DEFAULT_MODEL[provider],
        messages,
        max_tokens: maxTokens,
        temperature: opts.temperature != null ? opts.temperature : 0.6
      })
    });
    if (!res.ok) return { error: 'provider-' + res.status };
    const json = await res.json();
    const text = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    return text ? { text } : { error: 'empty' };
  } catch {
    return { error: 'network' };
  }
}

module.exports = { chat, activeProvider };
