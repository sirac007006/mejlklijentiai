// server.js - Dashboard web server
const express = require('express');
const path = require('path');
const database = require('./src/database');
const { PROFESSIONS, CITIES } = require('./src/professions');

require('dotenv').config({ override: true });

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ============================================
// DASHBOARD - Glavna strana
// ============================================
app.get('/', async (req, res) => {
  try {
    const stats = await database.getStats();
    const recentActivity = await database.getRecentActivity(15);
    const conversations = await database.getConversations();
    res.render('dashboard', { stats, recentActivity, conversations, page: 'dashboard' });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.render('dashboard', {
      stats: { overview: {}, byCountry: [], byProfession: [], byCity: [], dailyActivity: [], recentEmails: [], activeConversations: 0, convertedConversations: 0 },
      recentActivity: [], conversations: [], page: 'dashboard'
    });
  }
});

// ============================================
// BIZNISI - Lista/Pretraga
// ============================================
app.get('/businesses', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const filters = {
      search: req.query.search || '',
      country: req.query.country || '',
      profession: req.query.profession || '',
      status: req.query.status || ''
    };
    const data = await database.getBusinessesPaginated(page, 25, filters);
    res.render('businesses', { ...data, filters, professions: PROFESSIONS, cities: CITIES, page: 'businesses' });
  } catch (err) {
    console.error('Businesses error:', err);
    res.render('businesses', { businesses: [], total: 0, page: 1, perPage: 25, totalPages: 0, filters: {}, professions: PROFESSIONS, cities: CITIES, page: 'businesses' });
  }
});

// ============================================
// KONVERZACIJE
// ============================================
app.get('/conversations', async (req, res) => {
  try {
    const status = req.query.status || null;
    const conversations = await database.getConversations(status);
    res.render('conversations', { conversations, currentStatus: status, page: 'conversations' });
  } catch (err) {
    console.error('Conversations error:', err);
    res.render('conversations', { conversations: [], currentStatus: null, page: 'conversations' });
  }
});

app.get('/conversations/:uid', async (req, res) => {
  try {
    const messages = await database.getConversationMessages(req.params.uid);
    const convos = await database.getConversations();
    const conversation = convos.find(c => c.uid === req.params.uid);
    res.render('conversation-detail', { conversation, messages, page: 'conversations' });
  } catch (err) {
    console.error('Conversation detail error:', err);
    res.redirect('/conversations');
  }
});

// ============================================
// EMAIL LOG
// ============================================
app.get('/emails', async (req, res) => {
  try {
    const emails = await database.getEmailsLog(100);
    res.render('emails', { emails, page: 'emails' });
  } catch (err) {
    console.error('Emails error:', err);
    res.render('emails', { emails: [], page: 'emails' });
  }
});

// ============================================
// API ENDPOINTS (za AJAX)
// ============================================
app.get('/api/stats', async (req, res) => {
  try {
    const stats = await database.getStats();
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/businesses', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const data = await database.getBusinessesPaginated(page, 25, req.query);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/search', async (req, res) => {
  try {
    const results = await database.searchBusinesses(req.query.q || '');
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/businesses/:uid/notes', async (req, res) => {
  try {
    const updated = await database.updateBusiness(req.params.uid, { notes: req.body.notes });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/businesses/:uid/interested', async (req, res) => {
  try {
    const updated = await database.updateBusiness(req.params.uid, { interested: req.body.interested });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================
// STARTUP
// ============================================
async function start() {
  await database.initTables();
  app.listen(PORT, () => {
    console.log(`\n🌐 Dashboard aktivan: http://localhost:${PORT}`);
    console.log(`   Biznisi:       http://localhost:${PORT}/businesses`);
    console.log(`   Konverzacije:  http://localhost:${PORT}/conversations`);
    console.log(`   Email log:     http://localhost:${PORT}/emails`);
    console.log(`   API:           http://localhost:${PORT}/api/stats\n`);
  });
}

start().catch(err => {
  console.error('❌ Server greška:', err);
  process.exit(1);
});
