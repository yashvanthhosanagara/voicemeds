require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const medicinesApi = require('./api/medicines');
const labApi = require('./api/lab-report');
const reorderApi = require('./api/reorder');
const chatApi = require('./api/chat');
const aiClient = require('./ai/ai-client');

const app = express();
app.use(express.json({ limit: '5mb' }));

app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/medicines', medicinesApi);
app.use('/api/lab-report', labApi);
app.use('/api/reorder', reorderApi);
app.use('/api/chat', chatApi);

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    aiSummaries: Boolean(aiClient.activeProvider()),
    aiProvider: aiClient.activeProvider()
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`VoiceMeds running at http://localhost:${PORT}`);
});
