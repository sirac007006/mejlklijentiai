// autopilot.js - Automatizovan outreach sa persistentnim stanjem
// State se čuva u data/autopilot-state.json — nastavlja odakle je stao

const fs = require('fs');
const path = require('path');
const { scrapeBusinesses } = require('./src/scraper');
const { sendBatchEmails, checkForReplies } = require('./src/emailer');
const database = require('./src/database');
const { PROFESSIONS, CITIES } = require('./src/professions');

require('dotenv').config({ override: true });

const CONFIG = {
  scrapePerCycle: parseInt(process.env.SCRAPE_PER_CYCLE || '10'),
  emailsPerCycle: parseInt(process.env.EMAILS_PER_CYCLE || '10'),
  cyclePauseMinutes: parseInt(process.env.CYCLE_PAUSE_MINUTES || '30'),
  emailDelaySeconds: parseInt(process.env.EMAIL_DELAY_SECONDS || '60'),
  countryPriority: ['Crna Gora', 'Srbija', 'Bosna i Hercegovina', 'Hrvatska'],
  maxCycles: parseInt(process.env.MAX_CYCLES || '0'),
};

const STATE_FILE = path.join(__dirname, 'data', 'autopilot-state.json');

// ============================================
// State management — čuva se na disk
// ============================================
function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      console.log(`📂 State učitan: profesija #${saved.currentProfessionIndex}, grad #${saved.currentCityIndex}, država #${saved.currentCountryIndex}`);
      return {
        currentCountryIndex: saved.currentCountryIndex || 0,
        currentCityIndex: saved.currentCityIndex || 0,
        currentProfessionIndex: saved.currentProfessionIndex || 0,
        totalScraped: saved.totalScraped || 0,
        totalEmailed: saved.totalEmailed || 0,
        totalReplies: saved.totalReplies || 0,
        cycleCount: saved.cycleCount || 0,
        startedAt: saved.startedAt || new Date().toISOString(),
      };
    }
  } catch (e) {
    console.warn('⚠️ Ne mogu učitati state, krećem ispočetka');
  }

  return {
    currentCountryIndex: 0,
    currentCityIndex: 0,
    currentProfessionIndex: 0,
    totalScraped: 0,
    totalEmailed: 0,
    totalReplies: 0,
    cycleCount: 0,
    startedAt: new Date().toISOString(),
  };
}

function saveState() {
  try {
    const dir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (e) {
    console.warn('⚠️ Ne mogu sačuvati state:', e.message);
  }
}

let state = loadState();

// ============================================
// Sljedeći target — nastavlja odakle je stao
// ============================================
function getNextTarget() {
  const countries = CONFIG.countryPriority;

  // Overflow provjera
  if (state.currentCountryIndex >= countries.length) {
    state.currentCountryIndex = 0;
    state.currentCityIndex = 0;
    state.currentProfessionIndex = 0;
  }

  const country = countries[state.currentCountryIndex];
  const cities = CITIES[country];

  if (!cities || state.currentCityIndex >= cities.length) {
    state.currentCountryIndex++;
    state.currentCityIndex = 0;
    state.currentProfessionIndex = 0;
    saveState();
    if (state.currentCountryIndex >= countries.length) {
      state.currentCountryIndex = 0;
    }
    return getNextTarget();
  }

  const city = cities[state.currentCityIndex];

  if (state.currentProfessionIndex >= PROFESSIONS.length) {
    state.currentCityIndex++;
    state.currentProfessionIndex = 0;
    saveState();
    return getNextTarget();
  }

  const profession = PROFESSIONS[state.currentProfessionIndex];
  state.currentProfessionIndex++;
  saveState(); // Sačuvaj nakon svakog pomaka

  return { country, city, profession };
}

// ============================================
// FAZE
// ============================================
async function phase1_checkReplies() {
  console.log('\n' + '━'.repeat(50));
  console.log('📥 FAZA 1: Provjera odgovora...');
  console.log('━'.repeat(50));
  try {
    const n = await checkForReplies();
    state.totalReplies += n;
    console.log(n > 0 ? `   🎯 ${n} novih odgovora!` : `   ℹ️  Nema novih odgovora.`);
    return n;
  } catch (err) {
    console.error(`   ❌ Greška:`, err.message);
    return 0;
  }
}

async function phase2_scrape() {
  console.log('\n' + '━'.repeat(50));
  console.log('🔍 FAZA 2: Scraping...');
  console.log('━'.repeat(50));
  let scraped = 0;
  try {
    for (let i = 0; i < 3 && scraped < CONFIG.scrapePerCycle; i++) {
      const target = getNextTarget();
      const country = target.country;
      const city = target.city;
      const prof = target.profession;
      console.log(`\n   🎯 ${prof.name} → ${city}, ${country}`);
      const results = await scrapeBusinesses(prof.id, country, city);
      scraped += results.length;
      state.totalScraped += results.length;
      saveState();
      await sleep(5000);
    }
    console.log(`\n   📊 Scrape: +${scraped} novih`);
  } catch (err) {
    console.error(`   ❌ Greška:`, err.message);
  }
  return scraped;
}

async function phase3_sendEmails() {
  console.log('\n' + '━'.repeat(50));
  console.log('📧 FAZA 3: Slanje mejlova...');
  console.log('━'.repeat(50));
  try {
    process.env.DELAY_BETWEEN_EMAILS_MS = String(CONFIG.emailDelaySeconds * 1000);
    const result = await sendBatchEmails(CONFIG.emailsPerCycle);
    state.totalEmailed += result.sent;
    saveState();
    console.log(`   📊 Poslato: ${result.sent}, Neuspjelo: ${result.failed}`);
    return result;
  } catch (err) {
    console.error(`   ❌ Greška:`, err.message);
    return { sent: 0, failed: 0, limitReached: false };
  }
}

async function phase4_stats() {
  console.log('\n' + '━'.repeat(50));
  console.log('📊 FAZA 4: Statistika');
  console.log('━'.repeat(50));
  try {
    const stats = await database.getStats();
    await database.saveStatsSnapshot();
    const o = stats.overview;

    // Prikaži gdje smo
    const country = CONFIG.countryPriority[state.currentCountryIndex] || 'N/A';
    const cities = CITIES[country] || [];
    const city = cities[state.currentCityIndex] || 'N/A';
    const prof = PROFESSIONS[state.currentProfessionIndex] || { name: 'N/A' };

    console.log(`
   Pronađeno:       ${o.totalFound} biznisa
   Bez sajta:       ${o.withoutWebsite}
   Mejlova poslato: ${o.emailsSent}
   Odgovorilo:      ${o.responded} (${o.responseRate}%)
   Zainteresovano:  ${o.interested} (${o.conversionRate}%)

   Sljedeće: ${prof.name} → ${city}, ${country}
   Ukupno: scraped=${state.totalScraped} emailed=${state.totalEmailed} replies=${state.totalReplies}
   Ciklus: #${state.cycleCount} | Vrijeme: ${getRuntime()}
    `);
  } catch (err) {
    console.error(`   ❌`, err.message);
  }
}

// ============================================
// GLAVNI LOOP
// ============================================
async function runCycle() {
  state.cycleCount++;
  saveState();
  console.log('\n' + '═'.repeat(50));
  console.log(`🔄 CIKLUS #${state.cycleCount} — ${new Date().toLocaleString('sr-Latn')}`);
  console.log('═'.repeat(50));

  await phase1_checkReplies();
  await phase2_scrape();
  const emailResult = await phase3_sendEmails();
  await phase4_stats();

  // Ako je dostignut dnevni limit — zaustavi program
  if (emailResult.limitReached) {
    saveState();
    console.log('\n' + '═'.repeat(50));
    console.log('🛑 Dnevni limit mejlova dostignut!');
    console.log(`   Poslato danas: ${process.env.DAILY_EMAIL_LIMIT || 30}`);
    console.log('   Program se gasi. Pokreni ponovo sutra.');
    console.log('═'.repeat(50));
    try { await database.saveStatsSnapshot(); } catch (e) {}
    process.exit(0);
  }
}

async function start() {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║   🤖 WEBKUTAK AUTOPILOT v3.0            ║
  ║   Scrape → Email → Check Replies         ║
  ║   State se čuva — nastavlja odakle stane ║
  ╚══════════════════════════════════════════╝
  `);
  console.log(`⚙️  Scrape: ${CONFIG.scrapePerCycle}/ciklus | Email: ${CONFIG.emailsPerCycle}/ciklus | Pauza: ${CONFIG.cyclePauseMinutes}min\n`);

  await database.initTables();

  // Pokaži poziciju
  const country = CONFIG.countryPriority[state.currentCountryIndex] || '?';
  const cities = CITIES[country] || [];
  const city = cities[state.currentCityIndex] || '?';
  const prof = PROFESSIONS[state.currentProfessionIndex] || { name: '?' };
  console.log(`📍 Nastavljam od: ${prof.name} → ${city}, ${country}\n`);

  while (true) {
    try { await runCycle(); }
    catch (err) {
      console.error(`\n❌ GREŠKA: ${err.message}`);
      saveState();
      await sleep(5 * 60 * 1000);
      continue;
    }

    if (CONFIG.maxCycles > 0 && state.cycleCount >= CONFIG.maxCycles) {
      console.log(`\n✅ Max ciklusa dostignut (${CONFIG.maxCycles}).`);
      break;
    }

    const pauseMs = CONFIG.cyclePauseMinutes * 60 * 1000;
    console.log(`\n⏳ Sljedeći ciklus: ${new Date(Date.now() + pauseMs).toLocaleTimeString('sr-Latn')}`);
    await sleep(pauseMs);
  }
  process.exit(0);
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function getRuntime() {
  const diff = Date.now() - new Date(state.startedAt).getTime();
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// Reset komanda: node autopilot.js reset
if (process.argv[2] === 'reset') {
  try { fs.unlinkSync(STATE_FILE); } catch (e) {}
  console.log('✅ State resetovan. Sljedeći put kreće od početka.');
  process.exit(0);
}

process.on('SIGINT', async () => {
  saveState();
  console.log(`\n👋 Stop. State sačuvan. Scraped: ${state.totalScraped} | Emailed: ${state.totalEmailed}`);
  try { await database.saveStatsSnapshot(); } catch (e) {}
  process.exit(0);
});

start().catch(err => { console.error('❌', err); process.exit(1); });
