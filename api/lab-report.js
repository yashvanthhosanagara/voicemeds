const express = require('express');
const router = express.Router();

// Rule-based normal ranges (units: mg/dL for sugar/cholesterol, g/dL for haemoglobin, % for HbA1c, mmHg for BP)
const RULES = [
  { key: 'fastingSugar', label: 'Fasting blood sugar', unit: 'mg/dL', low: 70, high: 100,
    lowWord: 'low', highWord: 'high (possible sign of diabetes — please see your doctor)' },
  { key: 'hba1c', label: 'HbA1c (3-month sugar)', unit: '%', low: 4.0, high: 5.6,
    lowWord: 'low', highWord: 'high (above 6.4 suggests diabetes)' },
  { key: 'totalCholesterol', label: 'Total cholesterol', unit: 'mg/dL', low: 120, high: 200,
    lowWord: 'low', highWord: 'high (risk for the heart)' },
  { key: 'ldl', label: 'Bad cholesterol (LDL)', unit: 'mg/dL', low: 40, high: 100,
    lowWord: 'low', highWord: 'high (risk for the heart)' },
  { key: 'systolicBP', label: 'Systolic BP (upper number)', unit: 'mmHg', low: 90, high: 140,
    lowWord: 'low', highWord: 'high (risk for the heart and brain)' },
  { key: 'diastolicBP', label: 'Diastolic BP (lower number)', unit: 'mmHg', low: 60, high: 90,
    lowWord: 'low', highWord: 'high (risk for the heart and brain)' },
  { key: 'haemoglobin', label: 'Haemoglobin', unit: 'g/dL', low: 12.0, high: 17.0,
    lowWord: 'low (common in anaemia)', highWord: 'high' }
];

const SAMPLE_REPORT = `Patient: Srinivas R, Age 72
Fasting blood sugar: 138 mg/dL
HbA1c: 7.2 %
Total cholesterol: 244 mg/dL
LDL: 158 mg/dL
Systolic BP: 152 mmHg
Diastolic BP: 88 mmHg
Haemoglobin: 10.8 g/dL`;

// Extract numbers from report text, e.g. "HbA1c: 7.2 %" -> { hba1c: 7.2 }
function parseValues(text) {
  const values = {};
  const lower = text.toLowerCase();

  const grab = (patterns) => {
    for (const p of patterns) {
      const m = lower.match(p);
      if (m) return parseFloat(m[1]);
    }
    return null;
  };

  values.fastingSugar = grab([/fasting[^0-9\n]{0,30}?(\d+(?:\.\d+)?)/, /blood sugar[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/]);
  values.hba1c = grab([/hba1c[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/]);
  values.totalCholesterol = grab([/total cholesterol[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/, /cholesterol[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/]);
  values.ldl = grab([/\bldl[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/]);
  values.systolicBP = grab([/systolic[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/, /\b(\d{2,3})\s*\/\s*\d{2,3}\b/]);
  values.diastolicBP = grab([/diastolic[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/, /\d{2,3}\s*\/\s*(\d{2,3})\b/]);
  values.haemoglobin = grab([/haemoglobin[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/, /hemoglobin[^0-9\n]{0,20}?(\d+(?:\.\d+)?)/]);

  for (const k of Object.keys(values)) if (values[k] === null || Number.isNaN(values[k])) delete values[k];
  return values;
}

function applyRules(values) {
  return RULES
    .filter((r) => values[r.key] !== undefined)
    .map((r) => {
      const v = values[r.key];
      let status = 'normal';
      if (v < r.low) status = 'low';
      else if (v > r.high) status = 'high';
      return { key: r.key, label: r.label, unit: r.unit, value: v, normalLow: r.low, normalHigh: r.high, status };
  });
}

// Simple optional OpenAI call for a richer summary. Falls back silently on any error.
async function aiSummary(values, flagged) {
  if (!process.env.OPENAI_API_KEY) return null;
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'You explain blood test reports to elderly Indian patients in very simple words, 3 short sentences max, warm tone. Never diagnose; always advise meeting the doctor for abnormal values.' },
          { role: 'user', content: `Values: ${JSON.stringify(values)}. Flagged: ${JSON.stringify(flagged)}.` }
        ],
        max_tokens: 150
      })
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json.choices && json.choices[0] ? json.choices[0].message.content : null;
  } catch {
    return null;
  }
}

router.post('/analyze', async (req, res) => {
  let text = req.body && req.body.text;
  let usedSample = false;

  if (!text && req.body && req.body.base64) {
    try {
      const buf = Buffer.from(req.body.base64, 'base64');
      const isPdf = buf.slice(0, 4).toString() === '%PDF';
      if (isPdf) {
        const pdfParse = require('pdf-parse');
        const pdf = await pdfParse(buf);
        text = pdf.text;
      } else {
        text = buf.toString('utf8');
      }
    } catch {
      return res.status(400).json({ error: 'Could not read that file. Please upload a text or PDF report.' });
    }
  }

  if (!text) {
    text = SAMPLE_REPORT;
    usedSample = true;
  }

  const values = parseValues(text);
  const flagged = applyRules(values);
  const abnormal = flagged.filter((f) => f.status !== 'normal');

  const ai = await aiSummary(values, abnormal);
  res.json({
    ok: true,
    usedSample,
    keySet: Boolean(process.env.OPENAI_API_KEY),
    aiSummary: ai,
    values: flagged,
    abnormalCount: abnormal.length
  });
});

module.exports = router;
