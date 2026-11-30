const express = require('express');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const DATA_FILE = path.join(__dirname, '..', 'data', 'medicines.json');
const ordersFile = path.join(__dirname, '..', 'data', 'orders.json');

function loadData() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function saveOrders(orders) {
  fs.writeFileSync(ordersFile, JSON.stringify(orders, null, 2));
}

function loadOrders() {
  if (!fs.existsSync(ordersFile)) return [];
  return JSON.parse(fs.readFileSync(ordersFile, 'utf8'));
}

// Fuzzy match a spoken phrase against medicine names and purposes, e.g. "BP tablet" -> Telmisartan
function matchMedicine(spoken, medicines) {
  const s = (spoken || '').toLowerCase();
  if (!s) return null;

  let best = null;
  let bestScore = 0;
  for (const med of medicines) {
    const nameTokens = med.name.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3);
    const purposeTokens = med.purpose.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3);
    let score = 0;
    for (const t of [...nameTokens, ...purposeTokens]) {
      if (s.includes(t)) score += t.length;
    }
    if (s.includes('bp') && (med.purpose.includes('blood pressure'))) score += 4;
    if (s.includes('sugar') && med.purpose.includes('diabetes')) score += 4;
    if (s.includes('cholesterol') && med.purpose.includes('cholesterol')) score += 4;
    if (score > bestScore) {
      best = med;
      bestScore = score;
    }
  }
  return bestScore >= 4 ? best : null;
}

// POST /api/reorder/match { spoken: "order my BP tablet" }
router.post('/match', (req, res) => {
  const data = loadData();
  const spoken = req.body && req.body.spoken;
  const med = matchMedicine(spoken, data.medicines);
  if (!med) {
    return res.json({ ok: false, reason: 'not-understood' });
  }
  res.json({ ok: true, medicine: med, pharmacy: data.pharmacy, familyContact: data.familyContact });
});

// POST /api/reorder/place { medicineId } -> mock order + WhatsApp-style message
router.post('/place', (req, res) => {
  const data = loadData();
  const med = data.medicines.find((m) => m.id === (req.body && req.body.medicineId));
  if (!med) return res.status(404).json({ error: 'Medicine not found' });

  const orders = loadOrders();
  const orderId = 'ORD-' + Date.now().toString().slice(-6);
  const etaMinutes = 45;

  const order = {
    orderId,
    medicineId: med.id,
    medicineName: med.name,
    status: 'confirmed',
    placedAt: new Date().toISOString(),
    etaMinutes,
    pharmacy: data.pharmacy
  };
  orders.push(order);
  saveOrders(orders);

  // Simulated WhatsApp confirmation "sent" to the family contact
  const message =
    `VoiceMeds: Order ${orderId} placed. ${med.name} (${med.dose}) from ` +
    `${data.pharmacy.name}. Will be delivered in about ${etaMinutes} minutes. ` +
    `— sent for ${data.familyContact.name}`;

  res.json({
    ok: true,
    order,
    whatsapp: {
      to: data.familyContact.name,
      phone: data.familyContact.whatsapp,
      message,
      delivered: true
    }
  });
});

module.exports = router;
