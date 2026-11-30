const express = require('express');
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'medicines.json');

function loadData() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

// GET /api/medicines -> full list + adherence
module.exports = express.Router().get('/', (req, res) => {
  const data = loadData();
  const todaysTaken = data.adherence.filter(
    (a) => a.status === 'taken' && a.date === today()
  );
  res.json({ medicines: data.medicines, takenToday: todaysTaken.map((a) => a.medicineId) });
});

const router = module.exports;

router.post('/taken', (req, res) => {
  const { medicineId } = req.body || {};
  const data = loadData();
  const med = data.medicines.find((m) => m.id === medicineId);
  if (!med) return res.status(404).json({ error: 'Medicine not found' });

  data.adherence.push({
    medicineId,
    date: today(),
    time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    status: 'taken'
  });
  if (med.currentStrip > 0) med.currentStrip -= 1;
  saveData(data);
  res.json({ ok: true, remainingInStrip: med.currentStrip });
});

// POST /api/medicines/add { name, dose, time, purpose, appearance }
router.post('/add', (req, res) => {
  const { name, dose, time, purpose, appearance } = req.body || {};
  if (!name || !time) {
    return res.status(400).json({ error: 'Medicine name and time are required' });
  }
  const data = loadData();
  const med = {
    id: 'med-' + Date.now(),
    name: String(name).slice(0, 80),
    dose: String(dose || '1 tablet').slice(0, 40),
    time: String(time).slice(0, 5),
    purpose: String(purpose || '').slice(0, 80),
    appearance: String(appearance || '').slice(0, 120),
    afterFood: true,
    currentStrip: 30
  };
  data.medicines.push(med);
  saveData(data);
  res.json({ ok: true, medicine: med });
});

// POST /api/medicines/next { now: "HH:MM" } -> which tablet is next
router.post('/next', (req, res) => {
  const data = loadData();
  const now = (req.body && req.body.now) || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  const taken = new Set(
    data.adherence.filter((a) => a.status === 'taken' && a.date === today()).map((a) => a.medicineId)
  );
  const upcoming = data.medicines
    .filter((m) => !taken.has(m.id) && m.time >= now)
    .sort((a, b) => a.time.localeCompare(b.time));
  const overdue = data.medicines
    .filter((m) => !taken.has(m.id) && m.time < now)
    .sort((a, b) => a.time.localeCompare(b.time));
  res.json({ now, next: upcoming[0] || null, overdue: overdue[0] || null });
});
