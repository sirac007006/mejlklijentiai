// src/scraper.js - Scraper v3
// Koristi Serper.dev (2500 besplatnih pretraga/mj) za pronalaženje biznisa
// Flow: Serper Places → provjeri sajt → scrape sajt za email → Gemini predvidi IG
//
// Potrebno: SERPER_API_KEY u .env (registruj se na serper.dev, besplatno)

const axios = require('axios');
const cheerio = require('cheerio');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { addBusiness, isAlreadyContacted, getBusinesses } = require('./database');
const { PROFESSIONS, CITIES } = require('./professions');

require('dotenv').config();

const SERPER_KEY = process.env.SERPER_API_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;

let genAI, geminiModel;
if (GEMINI_KEY) {
  genAI = new GoogleGenerativeAI(GEMINI_KEY);
  geminiModel = genAI.getGenerativeModel({ model: 'models/gemini-2.5-flash-lite' });
}

const http = axios.create({
  timeout: 10000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept-Language': 'sr-Latn-ME,sr;q=0.9,en;q=0.8'
  }
});

const EMAIL_REGEX = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;

function isValidEmail(email) {
  const l = email.toLowerCase();
  const junk = [
    'example.com', 'test@', 'noreply', 'no-reply', '.png', '.jpg', '.gif',
    '.svg', '.css', '.js', 'wixpress', 'sentry', 'webpack', 'cloudflare',
    'googleapis', 'w3.org', 'schema.org', 'facebook.com', 'twitter.com',
    'instagram.com', 'google.com', 'placeholder', 'yourname', 'user@',
    'wordpress', '@2x', 'protection@', 'x@x', 'email@email'
  ];
  if (junk.some(j => l.includes(j))) return false;
  if (l.length < 6 || l.length > 80 || l.split('@')[0].length < 2) return false;
  return true;
}

function extractEmails(text) {
  if (!text) return [];
  return [...new Set((text.match(EMAIL_REGEX) || []).map(e => e.toLowerCase()).filter(isValidEmail))];
}

function normalizeName(name) {
  return name.toLowerCase()
    .replace(/["""''„"«»]/g, '')
    .replace(/\s*(d\.?o\.?o\.?|doo|s\.?p\.?|salon|studio|shop|bar|caffe|cafe)\s*/gi, ' ')
    .replace(/[^a-zčćšđžа-яё0-9\s]/gi, '')
    .replace(/\s+/g, ' ').trim();
}

// ============================================
// 1. SERPER.DEV - Google Maps Places search
//    1 pretraga = ~20 rezultata sa imenom, adresom, telefonom, websiteom
// ============================================
async function serperPlaces(query, countryCode = 'me') {
  if (!SERPER_KEY) {
    console.error('   ❌ SERPER_API_KEY nije postavljen! Registruj se na serper.dev (besplatno, 2500/mj)');
    return [];
  }

  try {
    const res = await axios.post('https://google.serper.dev/places', {
      q: query,
      gl: countryCode,
      hl: 'sr',
      num: 20
    }, {
      headers: { 'X-API-KEY': SERPER_KEY, 'Content-Type': 'application/json' },
      timeout: 15000
    });

    return (res.data.places || []).map(p => ({
      name: p.title || '',
      address: p.address || '',
      phone: p.phoneNumber || '',
      website: p.website || null,
      rating: p.rating || null,
      reviews: p.ratingCount || 0,
      cid: p.cid || null
    }));
  } catch (err) {
    if (err.response && err.response.status === 429) {
      console.error('   ❌ Serper rate limit! Čekaj ili upgrade plan.');
    } else {
      console.error('   ❌ Serper greška:', err.message);
    }
    return [];
  }
}

// Serper regular search (za email/IG traženje)
async function serperSearch(query, countryCode = 'me') {
  if (!SERPER_KEY) return [];

  try {
    const res = await axios.post('https://google.serper.dev/search', {
      q: query,
      gl: countryCode,
      hl: 'sr',
      num: 10
    }, {
      headers: { 'X-API-KEY': SERPER_KEY, 'Content-Type': 'application/json' },
      timeout: 15000
    });

    return (res.data.organic || []).map(r => ({
      title: r.title || '',
      link: r.link || '',
      snippet: r.snippet || ''
    }));
  } catch (err) {
    return [];
  }
}

// ============================================
// 2. SCRAPE WEBSITE za email
//    Ako biznis ima website → 95% šanse da email postoji na sajtu
// ============================================
async function scrapeWebsiteForEmail(url) {
  const emails = new Set();

  try {
    const res = await http.get(url);
    const $ = cheerio.load(res.data);

    // mailto: linkovi (najpouzdaniji)
    $('a[href^="mailto:"]').each((i, el) => {
      const href = $(el).attr('href').replace('mailto:', '').split('?')[0].trim();
      extractEmails(href).forEach(e => emails.add(e));
    });

    // Regex kroz HTML
    extractEmails(res.data).forEach(e => emails.add(e));

    // Ako nema na glavnoj, probaj /kontakt, /contact, /about
    if (emails.size === 0) {
      const subpages = [];
      $('a').each((i, el) => {
        const href = $(el).attr('href') || '';
        const text = ($(el).text() || '').toLowerCase();
        if (/kontakt|contact|about|o-nama|onama|impressum/.test(text + href)) {
          try {
            const full = href.startsWith('http') ? href : new URL(href, url).toString();
            if (!subpages.includes(full)) subpages.push(full);
          } catch (e) {}
        }
      });

      for (const sub of subpages.slice(0, 2)) {
        try {
          const subRes = await http.get(sub);
          extractEmails(subRes.data).forEach(e => emails.add(e));
          if (emails.size > 0) break;
        } catch (e) {}
        await sleep(500);
      }
    }
  } catch (e) {
    // Sajt nedostupan
  }

  return [...emails];
}

// ============================================
// 3. SERPER SEARCH za email (kad nema sajt)
//    Traži email u Google snippetima + FB stranici
// ============================================
async function searchForEmail(name, city) {
  const results = await serperSearch(`"${name}" ${city} email kontakt`);
  const emails = new Set();

  // Izvuci KLJUČNE riječi iz imena biznisa (min 4 slova, ignoriši generičke)
  const genericWords = [
    'doo', 'salon', 'studio', 'fast', 'food', 'restoran', 'restaurant',
    'kafic', 'caffe', 'cafe', 'bar', 'shop', 'auto', 'servis', 'service',
    'centar', 'center', 'agencija', 'agency', 'pranje', 'dubinsko',
    'podgorica', 'niksic', 'budva', 'bar', 'kotor', 'herceg', 'novi',
    'beograd', 'sarajevo', 'zagreb', 'crna', 'gora', 'srbija',
    'klima', 'fitnes', 'fitness', 'gym', 'teretana', 'frizer',
    'kucni', 'majstor', 'haus', 'elektricar', 'vodoinstalater'
  ];

  const bizWords = name.toLowerCase()
    .replace(/["""''„"«»\-–—.,()]/g, ' ')
    .replace(/\b(d\.?o\.?o\.?)\b/gi, '')
    .split(/\s+/)
    .filter(w => w.length >= 4 && !genericWords.includes(w));

  // Ako nema specifičnih riječi (npr. "A-Klima" → samo "klima" koja je generička)
  // koristi puno ime bez razmaka kao fallback
  const fullNameClean = name.toLowerCase().replace(/[^a-zčćšđž0-9]/gi, '');

  for (const r of results) {
    const foundEmails = [...extractEmails(r.snippet || ''), ...extractEmails(r.title || '')];
    const titleLower = (r.title || '').toLowerCase();

    for (const email of foundEmails) {
      const emailLocal = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '');

      // STROGA VALIDACIJA - mejl se prihvata SAMO ako:

      // 1. Neka ključna riječ iz imena biznisa (4+ slova) je u mejl adresi
      const wordMatch = bizWords.some(w => emailLocal.includes(w));

      // 2. Puno ime biznisa (spojeno) je u mejl adresi
      const fullMatch = fullNameClean.length >= 5 && emailLocal.includes(fullNameClean);

      // 3. Mejl lokalni dio je sličan imenu (npr. "abax" u "office.abax@gmail.com")
      //    I title rezultata sadrži IME biznisa (ne samo generičku riječ)
      const titleHasBizName = bizWords.some(w => titleLower.includes(w));
      const emailHasSomeBizPart = bizWords.some(w => w.length >= 4 && emailLocal.includes(w.substring(0, 4)));

      if (wordMatch || fullMatch || (titleHasBizName && emailHasSomeBizPart)) {
        console.log(`      ✓ Mejl validiran: ${email} (match za "${name}")`);
        emails.add(email);
      }
    }
  }

  // Fallback: Facebook stranica koja TAČNO odgovara biznisu
  if (emails.size === 0) {
    for (const r of results) {
      if (r.link && r.link.includes('facebook.com')) {
        const titleLower = (r.title || '').toLowerCase();
        // Title FB stranice MORA sadržavati ključnu riječ iz imena
        const titleMatch = bizWords.some(w => titleLower.includes(w));
        if (!titleMatch && !titleLower.includes(fullNameClean)) continue;

        try {
          const fbRes = await http.get(r.link);
          const fbEmails = extractEmails(fbRes.data);
          for (const e of fbEmails) {
            const local = e.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
            if (bizWords.some(w => local.includes(w)) || local.includes(fullNameClean)) {
              console.log(`      ✓ Mejl sa FB: ${e}`);
              emails.add(e);
            }
          }
        } catch (e) {}
        break;
      }
    }
  }

  if (emails.size === 0) {
    console.log(`      ✗ Nijedan mejl nije prošao validaciju za "${name}"`);
  }

  return [...emails];
}

// ============================================
// 4. GEMINI predviđa Instagram username + verify
// ============================================
async function predictInstagram(name, city, profession) {
  if (!geminiModel) return null;

  try {
    const result = await geminiModel.generateContent(
      `Za biznis "${name}" (${profession}) u gradu ${city}, predvidi 3 najvjerovatnija Instagram username-a.

PRAVILA:
- Vrati SAMO usernames, jedan po redu, bez @ i bez objašnjenja
- Biznisi na Balkanu koriste: ime + grad, skraćenice, underscore, tacke
- Ako ne možeš predvidjeti, vrati NEPOZNATO
- MAX 3 linije, svaki username u novom redu

PRIMJERI formata odgovora:
salon_stil_pg
salonstil
stilpodgorica`
    );

    const text = result.response.text().trim();
    if (text.toLowerCase().includes('nepoznato')) return [];

    return text.split('\n')
      .map(l => l.trim().replace(/^@/, '').replace(/[^a-zA-Z0-9_.]/g, '').toLowerCase())
      .filter(u => u.length >= 3 && u.length <= 30);
  } catch (e) {
    return [];
  }
}

async function checkInstagramExists(username) {
  try {
    const res = await http.get(`https://www.instagram.com/${username}/`, {
      timeout: 8000,
      maxRedirects: 3,
      validateStatus: s => s < 500
    });
    return res.status === 200 && !res.data.includes('Page Not Found') && !res.data.includes('Sorry, this page');
  } catch (e) {
    return false;
  }
}

async function findInstagram(name, city, profession) {
  // Metod 1: Gemini predvidi → provjeri postojanje
  const predictions = await predictInstagram(name, city, profession);
  for (const username of predictions.slice(0, 3)) {
    const exists = await checkInstagramExists(username);
    if (exists) {
      console.log(`      📸 IG (Gemini): @${username}`);
      return `https://www.instagram.com/${username}`;
    }
    await sleep(1000);
  }

  // Metod 2: Serper search (1 pretraga)
  const results = await serperSearch(`"${name}" ${city} instagram`);
  for (const r of results) {
    const match = (r.link + ' ' + (r.snippet || '')).match(/instagram\.com\/([a-zA-Z0-9_.]{3,30})/);
    if (match) {
      const u = match[1];
      if (!['explore', 'accounts', 'p', 'reel', 'stories', 'direct', 'tags', 'about'].includes(u)) {
        console.log(`      📸 IG (Search): @${u}`);
        return `https://www.instagram.com/${u}`;
      }
    }
  }

  return null;
}

// ============================================
// Country code mapping
// ============================================
const COUNTRY_CODES = {
  'Crna Gora': 'me',
  'Srbija': 'rs',
  'Bosna i Hercegovina': 'ba',
  'Hrvatska': 'hr'
};

// ============================================
// GLAVNI SCRAPER
// ============================================
async function scrapeBusinesses(professionId, country, city, options = {}) {
  const profession = PROFESSIONS.find(p => p.id === professionId);
  if (!profession) { console.error(`Profesija "${professionId}" ne postoji!`); return []; }

  if (!SERPER_KEY) {
    console.error('\n❌ SERPER_API_KEY nije postavljen!');
    console.error('   Registruj se na https://serper.dev (besplatno, 2500 pretraga/mj)');
    console.error('   Dodaj SERPER_API_KEY=tvoj_key u .env fajl\n');
    return [];
  }

  const cc = COUNTRY_CODES[country] || 'me';
  console.log(`\n🔍 ${profession.name} → ${city}, ${country}`);

  // Deduplicija
  const existing = await getBusinesses({ city });
  const existingNames = new Set(existing.map(b => normalizeName(b.name)));
  const seenThisRun = new Set();
  const results = [];

  for (const searchQuery of profession.searchQueries) {
    const fullQuery = `${searchQuery} ${city}`;
    console.log(`   🔎 "${fullQuery}"`);

    // === SERPER PLACES (1 pretraga = ~20 biznisa) ===
    const businesses = await serperPlaces(fullQuery, cc);
    console.log(`   📋 ${businesses.length} rezultata od Serper-a`);

    for (const biz of businesses) {
      if (!biz.name || biz.name.length < 3) continue;

      // Dedup
      const norm = normalizeName(biz.name);
      if (norm.length < 3 || seenThisRun.has(norm) || existingNames.has(norm)) continue;
      seenThisRun.add(norm);
      existingNames.add(norm);

      // Ima li sajt?
      const socialDomains = ['facebook.com', 'instagram.com', 'google.com', 'tripadvisor', 'tiktok.com', 'youtube.com', 'booking.com'];
      const hasWebsite = !!biz.website && !socialDomains.some(d => biz.website.includes(d));

      let email = null;
      let instagram = null;

      if (hasWebsite) {
        console.log(`   ⏭️  ${biz.name} — ima sajt`);
      } else {
        // NEMA SAJT → tražimo email i IG
        console.log(`   🎯 ${biz.name} — nema sajt, tražim kontakt...`);

        // A) Ako Serper vratio website koji je Facebook → scrape za email
        if (biz.website && biz.website.includes('facebook.com')) {
          try {
            const fbEmails = await scrapeWebsiteForEmail(biz.website);
            if (fbEmails.length > 0) {
              email = fbEmails[0];
              console.log(`      📧 Email (FB): ${email}`);
            }
          } catch (e) {}
        }

        // B) Serper search za email (1 pretraga)
        if (!email) {
          const foundEmails = await searchForEmail(biz.name, city);
          if (foundEmails.length > 0) {
            email = foundEmails[0];
            console.log(`      📧 Email (Search): ${email}`);
          }
        }

        // C) Instagram
        instagram = await findInstagram(biz.name, city, profession.name);
        if (!instagram) console.log(`      ❌ IG nije nađen`);

        if (!email && !instagram) console.log(`      ❌ Nijedan kontakt`);
      }

      const result = await addBusiness({
        name: biz.name,
        profession: profession.name,
        professionId: profession.id,
        city, country,
        address: biz.address || '',
        phone: biz.phone || '',
        email,
        allEmails: email ? [email] : [],
        hasWebsite,
        websiteUrl: hasWebsite ? biz.website : null,
        rating: biz.rating,
        reviews: biz.reviews,
        emailContext: profession.emailContext,
        suggestedFeatures: profession.suggestedFeatures,
        facebook: (biz.website && biz.website.includes('facebook.com')) ? biz.website : null,
        instagram,
        allPhones: biz.phone ? [biz.phone] : []
      });

      if (result.added) results.push(result.business);
      await sleep(1000);
    }

    await sleep(2000);
  }

  const noSite = results.filter(r => !r.has_website).length;
  const withEmail = results.filter(r => r.email).length;
  const withIG = results.filter(r => r.instagram).length;
  console.log(`\n   📊 +${results.length} novih | ${noSite} bez sajta | ${withEmail} email | ${withIG} IG`);

  return results;
}

async function scrapeCountry(country, professionIds = null) {
  const cities = CITIES[country];
  if (!cities) return;
  const profs = professionIds ? PROFESSIONS.filter(p => professionIds.includes(p.id)) : PROFESSIONS;
  for (const city of cities) {
    for (const prof of profs) {
      await scrapeBusinesses(prof.id, country, city);
      await sleep(3000);
    }
  }
}

async function scrapeAll(professionIds = null) {
  for (const country of Object.keys(CITIES)) {
    await scrapeCountry(country, professionIds);
    await sleep(5000);
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

module.exports = { scrapeBusinesses, scrapeCountry, scrapeAll, serperPlaces, serperSearch, findInstagram, searchForEmail, scrapeWebsiteForEmail };