// src/ai-engine.js - Gemini AI za generisanje personalizovanih mejlova i odgovora
// Podržava 3 tipa ponude: web sajt, SaaS rješenje, web + automatizacija
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config({ override: true });

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const liteModel = genAI.getGenerativeModel({ model: 'models/gemini-2.5-flash-lite' });
const flashModel = genAI.getGenerativeModel({ model: 'models/gemini-2.5-flash' });

async function aiGenerate(prompt) {
  try {
    const result = await liteModel.generateContent(prompt);
    return result.response.text();
  } catch (err) {
    if (err.message.includes('503') || err.message.includes('overloaded') || err.message.includes('UNAVAILABLE') || err.message.includes('404')) {
      console.warn('   ⚠️ flash-lite nedostupan, prebacujem na flash...');
    } else {
      throw err;
    }
  }
  try {
    const result = await flashModel.generateContent(prompt);
    return result.response.text();
  } catch (err) {
    if (err.message.includes('503') || err.message.includes('overloaded')) {
      console.warn('   ⚠️ flash zauzet, čekam 10s...');
      await new Promise(r => setTimeout(r, 10000));
      const result = await flashModel.generateContent(prompt);
      return result.response.text();
    }
    throw err;
  }
}

const COMPANY_INFO = {
  name: process.env.COMPANY_NAME || 'Webkutak',
  city: process.env.COMPANY_CITY || 'Podgorica',
  instagram: process.env.COMPANY_INSTAGRAM || '@webkutak',
  instagramUrl: process.env.COMPANY_INSTAGRAM_URL || 'https://www.instagram.com/webkutak',
  phone: process.env.COMPANY_PHONE || '+382XXXXXXXXX',
  contactName: process.env.COMPANY_CONTACT_NAME || 'Marko Ivanović'
};

// ============================================
// Odredi tip ponude na osnovu profesije
// ============================================
// SaaS kandidati: biznisi koji trebaju online zakazivanje + admin panel
const SAAS_PROFESSIONS = [
  'frizeri', 'kozmeticki_saloni', 'stomatolog', 'zubari',
  'auto_servis', 'vulkanizer', 'privatne_klinike',
  'noktarice', 'teretane', 'masaze_spa'
];

// Automatizacija kandidati: biznisi koji bi imali koristi od CRM-a i digitalizacije
const AUTOMATION_PROFESSIONS = [
  'racunovodje', 'advokati', 'agencije_nekretnine',
  'osiguranje', 'turizam_agencije', 'auto_skole',
  'projektni_biroi', 'privatne_klinike'
];

function getOfferType(professionId) {
  if (SAAS_PROFESSIONS.includes(professionId)) return 'saas';
  if (AUTOMATION_PROFESSIONS.includes(professionId)) return 'automation';
  return 'website';
}

// ============================================
// Generiši personalizovan prvi mejl
// ============================================
async function generateFirstEmail(business) {
  const offerType = getOfferType(business.professionId || '');

  let offerBlock = '';

  if (offerType === 'saas') {
    offerBlock = `
TIP PONUDE: SISTEM ZA ONLINE ZAKAZIVANJE + ADMINISTRACIJU
Ovo NIJE samo web sajt — ovo je kompletno rješenje za njihov posao:
- Online zakazivanje termina (klijenti sami biraju termin, bez poziva)
- Admin panel za upravljanje terminima, klijentima i zaposlenima
- Automatske email/SMS notifikacije za podsjetnike
- Klijentska baza sa istorijom posjeta
- Prikaz cjenovnika i usluga online
- Login za zaposlene sa njihovim rasporedom

KLJUČNA PORUKA: "Zamislite da klijenti sami zakazuju termine 24/7 bez da vi morate odgovarati na telefon. Mi pravimo upravo takve sisteme."

Naglasi da je ovo investicija koja im ŠTEDI VRIJEME i smanjuje propuštene termine.`;
  } else if (offerType === 'automation') {
    offerBlock = `
TIP PONUDE: WEB + AUTOMATIZACIJA POSLOVANJA
Ne prodaješ im "sajt" — prodaješ im digitalizaciju i automatizaciju:
- Kontakt forma koja automatski šalje upite u njihov dashboard
- Interni panel za praćenje klijenata i upita (mini CRM)
- Automatsko generisanje ponuda/faktura
- Login za klijente da prate status
- Dashboard sa statistikama poslovanja

KLJUČNA PORUKA: "Automatizujemo vaše poslovanje — sve na jednom mjestu, bez papira i excel tabela."

Naglasi da ovo ZAMJENJUJE haotičnu komunikaciju i ručni rad.`;
  } else {
    offerBlock = `
TIP PONUDE: KVALITETAN WEB SAJT
Klasičan sajt prilagođen njihovom poslu:
- Informacije o biznisu, lokacija, kontakt
- Galerija radova/proizvoda
- Eventualno online narudžbina ili katalog

KLJUČNA PORUKA: Konkretan sajt koji rješava njihov specifičan problem.`;
  }

  const prompt = `
Ti si ${COMPANY_INFO.contactName}, osnivač WebKutak-a iz Podgorice. Pišeš mejl vlasniku biznisa.

O WEBKUTAK-U:
- Agencija za web razvoj iz Podgorice, aktivna od 2024.
- Preko 15 završenih projekata za klijente iz regiona
- Usluge: web sajtovi, web aplikacije, mobilne aplikacije (React Native), sistemi za zakazivanje, admin paneli, CRM rješenja, e-commerce, UI/UX dizajn
- Tehnologije: React, Node.js, PostgreSQL, MySQL, MongoDB
- Instagram sa svim radovima: ${COMPANY_INFO.instagramUrl}

BIZNIS KOME PIŠEŠ:
- Ime: ${business.name}
- Vrsta posla: ${business.profession}
- Grad: ${business.city}, ${business.country}
- Kontekst: ${business.emailContext || ''}
- Korisne funkcije: ${business.suggestedFeatures || ''}

${offerBlock}

STROGA PRAVILA:
1. Piši na SRPSKOM (ijekavica za CG/BiH, ekavica za Srbiju)
2. Max 150-200 riječi
3. PERSONALIZACIJA:
   - Pomeni IME biznisa
   - Objasni KONKRETNO šta bi NJIHOV sistem/sajt radio — specifično za njihov posao
   - Budi SPECIFIČAN
4. TON: Profesionalan ali pristupačan
5. STRUKTURA:
   - Predstavi se kratko (1 rečenica)
   - Pomeni problem koji imaju (nema sajt, ručno zakazivanje, haotična komunikacija...)
   - 2-3 rečenice šta KONKRETNO rješavaš za njih
   - Pomeni 15+ projekata i @webkutak Instagram
   - Poziv da odgovore
6. Potpis: ${COMPANY_INFO.contactName}, WebKutak

ZABRANJENE FRAZE:
- "online prisutnost" / "digitalna prisutnost" / "digitalno doba"
- "besplatno" / "ponuda" / "akcija" / "promocija" / "popust"
- "HITNO" / "ne propustite"
- "unaprijedite poslovanje" / "unapređenje poslovanja" / "povećajte vidljivost"
- "Poštovani" / "Poštovana" — koristi "Zdravo" umjesto toga
- Ne stavljaj markdown linkove [tekst](url) — stavi samo URL

Subject: kratak i konkretan

VRATI ODGOVOR U FORMATU:
SUBJECT: [naslov mejla]
---
[tijelo mejla]
`;

  try {
    const text = await aiGenerate(prompt);

    const parts = text.split('---');
    let subject = `Web sajt za ${business.name}`;
    let body = text;

    if (parts.length >= 2) {
      subject = parts[0].replace('SUBJECT:', '').replace(/[*#]/g, '').trim();
      body = parts.slice(1).join('---').replace(/[*#]/g, '').trim();
    }

    // Očisti subject od navodnika i viška
    subject = subject.replace(/^["']+|["']+$/g, '').trim();
    if (subject.toLowerCase().includes('unapređenje poslovanja') || subject.toLowerCase().includes('unapredjenje')) {
      subject = `Web sajt za ${business.name}`;
    }

    // Očisti body
    body = body
      // Ukloni SUBJECT linije ako su procurele u body
      .replace(/^SUBJECT:.*\n?/gmi, '')
      // Zabranjene fraze
      .replace(/online?\s*prisutnost/gi, 'web sajt')
      .replace(/digital(na|nu|ne)?\s*prisutnost/gi, 'web sajt')
      .replace(/digital(no|nom)?\s*dob(a|u)/gi, 'danas')
      .replace(/unapri?jedi(te|ti)?\s+poslovanje/gi, 'poboljšate rad')
      // "Poštovani" → "Zdravo"
      .replace(/^Poštovani[,.]?\s*/i, 'Zdravo,\n\n')
      .replace(/^Poštovana[,.]?\s*/i, 'Zdravo,\n\n')
      // Ukloni markdown linkove [text](url) → text url
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$2')
      .trim();

    return { subject, body };
  } catch (error) {
    console.error('Gemini greška:', error.message);
    return generateFallbackEmail(business);
  }
}

// ============================================
// Generiši odgovor na mejl klijenta
// ============================================
async function generateReply(business, conversationHistory, latestMessage) {
  const prompt = `
Ti si ${COMPANY_INFO.contactName} iz ${COMPANY_INFO.name}. Odgovaraš na mejl od potencijalnog klijenta.

INFORMACIJE O BIZNISU:
- Ime: ${business.name}
- Profesija: ${business.profession}
- Grad: ${business.city}

ISTORIJA KONVERZACIJE:
${conversationHistory.map(m => `[${m.from}]: ${m.text}`).join('\n')}

ZADNJI MEJL OD KLIJENTA:
${latestMessage}

PRAVILA:
1. Piši na srpskom, prirodno i prijateljski
2. Odgovori konkretno na njihovo pitanje
3. Ako pitaju za cijenu - reci da zavisi od projekta i predloži kratak poziv da razgovarate
4. Ako su zainteresovani - predloži poziv ili sastanak
5. Ako nisu zainteresovani - zahvali se ljubazno
6. Ne budi napadan
7. Rokovi: 2-4 sedmice za standardan sajt, 4-8 za složenije sisteme
8. Max 100-150 riječi
9. Potpis: ${COMPANY_INFO.contactName}, ${COMPANY_INFO.name}
10. NIKAD: "online prisutnost", "digitalna prisutnost", "digitalno doba"

VRATI:
SENTIMENT: [positive/neutral/negative]
INTERESTED: [true/false/unknown]
---
[tijelo odgovora]
`;

  try {
    const text = await aiGenerate(prompt);
    const parts = text.split('---');
    let sentiment = 'neutral', interested = null, body = text;
    if (parts.length >= 2) {
      const meta = parts[0];
      if (meta.includes('positive')) sentiment = 'positive';
      if (meta.includes('negative')) sentiment = 'negative';
      if (meta.includes('INTERESTED: true')) interested = true;
      if (meta.includes('INTERESTED: false')) interested = false;
      body = parts.slice(1).join('---').trim();
    }
    return { body, sentiment, interested };
  } catch (error) {
    console.error('Gemini greška:', error.message);
    return {
      body: `Hvala Vam na odgovoru! Rado bih se čuo sa Vama da razgovaramo detaljnije. Možete me kontaktirati na ${COMPANY_INFO.phone}.\n\nSrdačan pozdrav,\n${COMPANY_INFO.contactName}, ${COMPANY_INFO.name}`,
      sentiment: 'neutral', interested: null
    };
  }
}

// ============================================
// Analiziraj odgovor klijenta
// ============================================
async function analyzeReply(business, replyText) {
  const prompt = `
Analiziraj mejl od potencijalnog klijenta koji je odgovorio na ponudu za web sajt/sistem.

BIZNIS: ${business.name} (${business.profession}, ${business.city})

TEKST: ${replyText}

Vrati SAMO JSON:
{"sentiment":"positive/neutral/negative","interested":true/false/null,"wantsCall":true/false,"wantsPrice":true/false,"hasQuestion":true/false,"summary":"kratko na srpskom","suggestedAction":"predlog"}
`;
  try {
    const text = await aiGenerate(prompt);
    return JSON.parse(text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
  } catch (error) {
    return { sentiment: 'neutral', interested: null, wantsCall: false, wantsPrice: false, hasQuestion: false, summary: 'Greška', suggestedAction: 'Ručno pregledati' };
  }
}

// ============================================
// Fallback
// ============================================
function generateFallbackEmail(business) {
  return {
    subject: `Web sajt za ${business.name}`,
    body: `Zdravo,\n\nJa sam ${COMPANY_INFO.contactName}, osnivač ${COMPANY_INFO.name}-a, agencije za web razvoj iz ${COMPANY_INFO.city}.\n\nPrimijetio sam da ${business.name} trenutno nema svoj web sajt. Mislim da bi vam sajt mogao značajno pomoći - ${business.emailContext || 'posebno za privlačenje novih klijenata'}.\n\nImamo preko 15 završenih projekata. Pogledajte naše radove na ${COMPANY_INFO.instagramUrl}\n\nAko vas zanima, slobodno odgovorite ili me pozovite na ${COMPANY_INFO.phone}.\n\nSrdačan pozdrav,\n${COMPANY_INFO.contactName}\n${COMPANY_INFO.name}`
  };
}

module.exports = { generateFirstEmail, generateReply, analyzeReply, generateFallbackEmail, getOfferType };