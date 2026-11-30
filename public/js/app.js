// VoiceMeds app logic: speech in/out, medicines, lab report, reorder
/* global I18N, t, setLang, currentLang */

const $ = (id) => document.getElementById(id);

const state = {
  medicines: [],
  takenToday: [],
  reportValues: [],
  abnormalCount: 0,
  aiSummary: null,
  keySet: true,
  pendingOrder: null,
  chatLog: []
};

const sessionId = Math.random().toString(36).slice(2, 10);

/* ---------- Speech ---------- */
const synth = window.speechSynthesis;
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let recog = null;

function speak(text) {
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = currentLang;
  u.rate = 0.92;
  const voices = synth.getVoices().filter((v) => v.lang.startsWith(currentLang.slice(0, 2)));
  if (voices.length) u.voice = voices.find((v) => v.lang === currentLang) || voices[0];
  synth.speak(u);
}

function startListening() {
  if (!SpeechRec) {
    toast(t('micNotSupported'));
    speak(t('micNotSupported'));
    return;
  }
  recog = new SpeechRec();
  recog.lang = currentLang;
  recog.interimResults = false;
  recog.maxAlternatives = 1;

  $('micBtn').classList.add('listening');
  $('micLabel').textContent = t('micListening');

  recog.onresult = (e) => {
    const said = e.results[0][0].transcript;
    $('heardLine').textContent = t('heardYou') + ' "' + said + '"';
    handleCommand(said);
  };
  recog.onerror = () => {};
  recog.onend = () => {
    $('micBtn').classList.remove('listening');
    $('micLabel').textContent = t('micIdle');
  };
  try { recog.start(); } catch { /* already started */ }
}

/* ---------- Command routing ---------- */
const KEYWORDS = {
  which: ['which', 'now', 'tablet', 'medicine', 'कौन', 'अब', 'गोली', 'दवा', 'ಯಾವ', 'ಈಗ', 'ಮಾತ್ರೆ', 'எந்த', 'இப்போது', 'மாத்திரை', 'कोणती', 'आता', 'गोळी'],
  report: ['report', 'lab', 'test', 'रिपोर्ट', 'जाँच', 'रक्त', 'ರಿಪೋರ್ಟ್', 'ಪರೀಕ್ಷೆ', 'ரிப்போர்ட்', 'சோதனை', 'ரத்த', 'रिपोर्ट'],
  order: ['order', 'buy', 'मँग', 'माग', 'आर्डर', 'ಆರ್ಡರ್', 'ಖರೀದಿ', 'ஆர்டர்', 'வாங்க', 'ऑर्डर']
};

function classify(said) {
  const s = said.toLowerCase();
  const score = { which: 0, report: 0, order: 0 };
  for (const [intent, words] of Object.entries(KEYWORDS)) {
    for (const w of words) if (s.includes(w)) score[intent]++;
  }
  const best = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (best[0][1] === 0) return null;
  return best[0][0];
}

function handleCommand(said) {
  const intent = classify(said);
  if (intent === 'which') {
    showScreen('main');
    answerWhichTablet(true);
  } else if (intent === 'report') {
    openReport();
  } else if (intent === 'order') {
    openReorder(said);
  } else {
    chatWithAI(said);
  }
}

/* ---------- AI conversation (free-key providers) ---------- */
async function chatWithAI(message) {
  $('heardLine').textContent = '...';
  pushBubble('user', message);
  const thinking = pushBubble('ai', '...');
  thinking.classList.add('thinking');
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, language: currentLang, sessionId })
    });
    const data = await res.json();
    thinking.remove();
    const reply = data && data.reply;
    if (res.ok && reply) {
      $('heardLine').textContent = reply;
      pushBubble('ai', reply);
      speak(reply);
    } else if (res.status === 503) {
      toast(t('needKeyFull'));
      speak(t('needKeyFull'));
    } else {
      toast(t('aiBusy'));
      speak(t('aiBusy'));
    }
  } catch {
    thinking.remove();
    toast(t('aiBusy'));
    speak(t('aiBusy'));
  }
}

function pushBubble(role, text) {
  const conv = $('conversation');
  conv.hidden = false;
  const b = document.createElement('div');
  b.className = 'bubble ' + role;
  b.textContent = text;
  $('convLog').appendChild(b);
  $('convLog').scrollTop = $('convLog').scrollHeight;
  return b;
}

/* ---------- Flow 1: medicines ---------- */
async function loadMedicines() {
  try {
    const res = await fetch('/api/medicines');
    const data = await res.json();
    state.medicines = data.medicines || [];
    state.takenToday = data.takenToday || [];
    renderReminders();
    renderRing();
  } catch {
    toast('Could not load medicines');
  }
}

function nextMedicine() {
  const now = new Date().toTimeString().slice(0, 5);
  const takenSet = new Set(state.takenToday);
  const pending = state.medicines.filter((m) => !takenSet.has(m.id));
  const upcoming = pending.filter((m) => m.time >= now).sort((a, b) => a.time.localeCompare(b.time));
  const overdue = pending.filter((m) => m.time < now).sort((a, b) => a.time.localeCompare(b.time));
  return { next: upcoming[0] || null, overdue: overdue[0] || null, pendingLeft: pending.length };
}

function renderRing() {
  const total = state.medicines.length;
  const pct = total ? Math.round((state.takenToday.length / total) * 100) : 0;
  $('ringPct').textContent = pct + '%';
  $('ringSub').textContent = t('today');
  $('ringFg').style.strokeDashoffset = 264 - (264 * pct) / 100;
  $('ringFg').style.stroke = pct === 100 ? 'var(--green)' : pct >= 50 ? 'var(--teal)' : 'var(--amber)';
}

function answerWhichTablet(aloud) {
  const { next, overdue, pendingLeft } = nextMedicine();
  let line;
  if (next) {
    line = `${t('nextDoseIs')} ${next.name}, ${t('at')} ${next.time}. ${next.dose}.`;
    if (overdue) line += ' ' + t('overdue');
  } else if (overdue) {
    line = t('overdue') + ' ' + overdue.name + '.';
  } else if (pendingLeft === 0 && state.medicines.length) {
    line = t('allTaken');
  } else {
    line = t('nothingScheduled');
  }
  $('heardLine').textContent = line;
  if (aloud) speak(line);
}

function renderReminders() {
  const list = $('reminderList');
  list.innerHTML = '';
  const takenSet = new Set(state.takenToday);
  for (const med of state.medicines) {
    const isTaken = takenSet.has(med.id);
    const card = document.createElement('div');
    card.className = 'reminder-card' + (isTaken ? ' taken' : '');

    const name = document.createElement('div');
    name.className = 'reminder-name';
    name.textContent = med.name;

    const time = document.createElement('div');
    time.className = 'reminder-time';
    time.textContent = med.time;

    const meta = document.createElement('div');
    meta.className = 'reminder-meta';
    meta.textContent = `${med.dose} · ${med.purpose || ''}${med.appearance ? ' · ' + med.appearance : ''}`;

    const btn = document.createElement('button');
    btn.className = 'btn-taken';
    btn.textContent = isTaken ? t('takenDone') : t('taken');
    btn.disabled = isTaken;
    btn.onclick = () => markTaken(med.id);

    card.append(name, time, meta);
    if (!isTaken) card.appendChild(btn);
    else {
      const done = document.createElement('div');
      done.className = 'btn-taken';
      done.style.background = 'var(--line)';
      done.style.color = 'var(--ink-faint)';
      done.textContent = t('takenDone');
      card.appendChild(done);
    }
    list.appendChild(card);
  }
}

async function markTaken(id) {
  try {
    await fetch('/api/medicines/taken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ medicineId: id })
    });
    state.takenToday.push(id);
    renderReminders();
    renderRing();
    const med = state.medicines.find((m) => m.id === id);
    speak(`${med.name} — ${t('takenDone')}`);
  } catch {
    toast('Could not save');
  }
}

/* ---------- Flow 2: lab report ---------- */
function openReport() {
  showScreen('report');
  $('reportResult').classList.add('hidden');
}

async function analyzeReport(payload) {
  const res = await fetch('/api/lab-report/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) { toast(data.error || 'Error'); return; }

  state.reportValues = data.values || [];
  state.abnormalCount = data.abnormalCount || 0;
  state.aiSummary = data.aiSummary;
  state.keySet = data.keySet;
  renderReport();
}

function renderReport() {
  const box = $('reportTable');
  box.innerHTML = '';
  $('reportResult').classList.remove('hidden');

  if (!state.reportValues.length) {
    box.textContent = t('noValuesFound');
    speak(t('noValuesFound'));
    return;
  }

  for (const row of state.reportValues) {
    const div = document.createElement('div');
    div.className = 'report-row' + (row.status !== 'normal' ? ' abnormal' : '');
    const statusWord = row.status === 'normal' ? t('normal') : row.status === 'high' ? t('high') : t('low');
    div.innerHTML = `<span>${row.label}</span><span class="val">${row.value} ${row.unit} — ${statusWord}</span>`;
    box.appendChild(div);
  }

  const summaryBox = $('summaryBox');
  summaryBox.innerHTML = '';
  const label = document.createElement('strong');
  label.textContent = t('aiSummaryLabel') + ' ';
  summaryBox.appendChild(label);
  summaryBox.appendChild(document.createTextNode(state.aiSummary || aiFallbackText()));

  const note = $('aiKeyNote');
  if (!state.keySet) {
    note.hidden = false;
    note.textContent = t('keyNotSetShort');
  } else {
    note.hidden = true;
  }

  speak(t('speakReportLine', state.abnormalCount) + ' ' + (state.aiSummary || aiFallbackText()));
}

function aiFallbackText() {
  const bad = state.reportValues.filter((r) => r.status !== 'normal');
  if (!bad.length) return t('speakReportLine', 0);
  return bad.map((r) => `${r.label}: ${t(r.status)} (${r.value} ${r.unit}). `).join(' ') +
    ' ' + { 'en-IN': 'Please show this report to your doctor.',
            'hi-IN': 'कृपया यह रिपोर्ट अपने डॉक्टर को दिखाएँ।',
            'kn-IN': 'ದಯವಿಟ್ಟು ಈ ರಿಪೋರ್ಟ್ ವೈದ್ಯರಿಗೆ ತೋರಿಸಿ.',
            'ta-IN': 'இந்த ரிப்போர்ட்டை உங்கள் மருத்துவரிடம் காட்டுங்கள்.',
            'mr-IN': 'कृपया हा रिपोर्ट तुमच्या डॉक्टरांना दाखवा.' }[currentLang];
}

/* ---------- Flow 3: reorder ---------- */
function openReorder(spoken) {
  showScreen('order');
  const body = $('orderBody');
  body.innerHTML = '';

  if (spoken) {
    // Ask backend to match the spoken phrase to a medicine
    fetch('/api/reorder/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spoken })
    }).then((r) => r.json()).then((data) => {
      if (data.ok) {
        showConfirm(data.medicine, data.pharmacy, data.familyContact);
        speak(t('orderConfirm') + ': ' + data.medicine.name);
      } else {
        renderOrderPicker();
        speak(t('notUnderstood') + ' ' + t('orderPrompt'));
      }
    });
  } else {
    renderOrderPicker();
  }
}

function renderOrderPicker() {
  const body = $('orderBody');
  body.innerHTML = '';
  const p = document.createElement('p');
  p.style.cssText = 'font-size:1.2rem;margin-bottom:16px;line-height:1.4';
  p.textContent = t('orderPrompt');
  body.appendChild(p);

  for (const med of state.medicines) {
    const card = document.createElement('button');
    card.className = 'card';
    card.style.marginBottom = '12px';
    card.innerHTML = `<span>${med.name}</span><span style="font-size:1rem;font-weight:400">${med.purpose || ''} · ${med.dose}</span>`;
    card.onclick = () => showConfirm(med);
    body.appendChild(card);
  }
}

function showConfirm(med, pharmacy, family) {
  state.pendingOrder = med;
  const body = $('orderBody');
  body.innerHTML = `
    <div class="order-card">
      <h3>${med.name}</h3>
      <p>${med.dose} · ${med.purpose || ''}</p>
      <p style="margin-top:8px;color:var(--ink-soft)">${(pharmacy && pharmacy.name) || 'Seva Medicals'}</p>
      <button class="btn-primary" id="placeOrderBtn">${t('orderConfirm')}</button>
    </div>`;
  $('placeOrderBtn').onclick = () => placeOrder(med);
}

async function placeOrder(med) {
  try {
    const res = await fetch('/api/reorder/place', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ medicineId: med.id })
    });
    const data = await res.json();
    if (!res.ok) { toast(data.error || 'Error'); return; }
    renderOrderDone(data);
    speak(t('orderPlaced') + ' ' + data.whatsapp.message);
  } catch {
    toast('Order failed');
  }
}

function renderOrderDone(data) {
  const body = $('orderBody');
  body.innerHTML = `
    <div class="order-card">
      <h3>✓ ${t('orderPlaced')}</h3>
      <p><strong>${data.order.orderId}</strong></p>
      <p>${data.order.medicineName}</p>
      <p>${data.order.pharmacy.name}</p>
      <p style="margin-top:8px">${t('orderEta')} ${data.order.etaMinutes} ${t('minutes')}.</p>
    </div>
    <div class="order-card">
      <h3>${t('whatsappSent')}</h3>
      <div class="chat-bubble">
        ${data.whatsapp.message}
        <div class="chat-meta">${data.whatsapp.to} · ${data.whatsapp.phone} <span class="chat-tick">✓✓</span></div>
      </div>
    </div>`;
}

/* ---------- UI helpers ---------- */
function showScreen(which) {
  $('mainScreen').classList.toggle('hidden', which !== 'main');
  $('reportScreen').classList.toggle('hidden', which !== 'report');
  $('orderScreen').classList.toggle('hidden', which !== 'order');
  window.scrollTo(0, 0);
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}

function renderTexts() {
  document.documentElement.lang = currentLang;
  $('headline').textContent = t('headline');
  $('subline').textContent = t('subline');
  $('micLabel').textContent = t('micIdle');
  $('cardWhich').innerHTML = '<span class="emoji">💊</span>' + t('whichMed');
  $('cardReport').innerHTML = '<span class="emoji">📋</span>' + t('labReport');
  $('cardReorder').innerHTML = '<span class="emoji">🛒</span>' + t('reorder');
  $('remindersTitle').textContent = t('reminders');
  $('brandTag').textContent = t('brandTag');
  $('convTitle').textContent = t('convTitle');
  $('clearChat').textContent = t('clearChat');
  $('addMedBtn').textContent = '+ ' + t('addMedicine');
  $('addTitle').textContent = t('addMedicine');
  $('addSubmit').textContent = t('saveMedicine');
  $('lblName').textContent = t('lblName');
  $('lblDose').textContent = t('lblDose');
  $('lblTime').textContent = t('lblTime');
  $('lblPurpose').textContent = t('lblPurpose');
  $('lblLooks').textContent = t('lblLooks');
  $('reportHeadline').textContent = t('reportTitle');
  $('useSampleBtn').textContent = t('useSample');
  $('uploadLabel').textContent = t('uploadReport');
  $('reportValuesTitle').textContent = t('reportValues');
  $('orderHeadline').textContent = t('orderTitle');
  renderReminders();
  for (const b of document.querySelectorAll('.lang-btn')) {
    b.classList.toggle('active', b.dataset.lang === currentLang);
  }
}

/* ---------- Events ---------- */
$('micBtn').onclick = startListening;
for (const chip of document.querySelectorAll('.chip')) {
  chip.onclick = () => chatWithAI(chip.dataset.say);
}
$('clearChat').onclick = () => {
  state.chatLog = [];
  $('convLog').innerHTML = '';
  $('conversation').hidden = true;
  $('heardLine').textContent = '';
};
$('addMedBtn').onclick = () => showScreen('add');
$('addBack').onclick = () => showScreen('main');

$('addForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const res = await fetch('/api/medicines/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: $('fName').value,
        dose: $('fDose').value || '1 tablet',
        time: $('fTime').value,
        purpose: $('fPurpose').value,
        appearance: $('fLooks').value
      })
    });
    const data = await res.json();
    if (!res.ok) { toast(data.error || 'Error'); return; }
    state.medicines.push(data.medicine);
    $('addForm').reset();
    $('fTime').value = '08:00';
    showScreen('main');
    renderReminders();
    renderRing();
    speak(data.medicine.name + ' — ' + t('savedOk'));
    toast(data.medicine.name + ' ✓');
  } catch {
    toast('Could not save');
  }
};
$('cardWhich').onclick = () => { showScreen('main'); answerWhichTablet(true); };
$('cardReport').onclick = openReport;
$('cardReorder').onclick = () => openReorder();
$('reportBack').onclick = () => showScreen('main');
$('orderBack').onclick = () => showScreen('main');
$('useSampleBtn').onclick = () => analyzeReport({});
$('uploadLabel').onclick = () => $('reportFile').click();

$('reportFile').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const base64 = reader.result.split(',')[1];
    analyzeReport({ base64 });
  };
  reader.readAsDataURL(file);
};

for (const btn of document.querySelectorAll('.lang-btn')) {
  btn.onclick = () => {
    setLang(btn.dataset.lang);
    renderTexts();
    speak(t('headline'));
  };
}

/* ---------- Init ---------- */
fetch('/api/health').then((r) => r.json()).then((h) => {
  if (h.ok && !h.aiSummaries) {
    const note = $('aiKeyNote');
    note.hidden = false;
    note.textContent = t('keyNotSetShort');
  }
}).catch(() => {});

loadMedicines();
renderTexts();
if (synth) synth.onvoiceschanged = () => {};
