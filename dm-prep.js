// dm-prep.js - Priprema Instagram DM poruka
// Pokreni: node dm-prep.js [broj]

const { GoogleGenerativeAI } = require('@google/generative-ai');
const database = require('./src/database');
const { findInstagram } = require('./src/scraper');
const { getOfferType } = require('./src/ai-engine');
const fs = require('fs');
const path = require('path');

require('dotenv').config({ override: true });

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'models/gemini-2.5-flash-lite' });

const WEBKUTAK_INFO = `WebKutak — agencija za web razvoj iz Podgorice, 15+ projekata.
Radimo: web sajtove, web aplikacije, mobilne aplikacije, sisteme za online zakazivanje,
admin panele, CRM rješenja, e-commerce, UI/UX dizajn.
Osnivač: Marko Ivanović. Instagram: @webkutak`;

async function generateDM(business) {
  const offerType = getOfferType(business.profession_id || '');

  let offerContext = '';
  if (offerType === 'saas') {
    offerContext = `
PONUDI IM: Sistem za online zakazivanje termina + admin panel.
Klijenti sami zakazuju 24/7, automatski podsjetnici, baza klijenata, raspored zaposlenih.
KLJUČNO: Ovo im štedi vrijeme i smanjuje propuštene termine. Nije "samo sajt" — ovo je alat za posao.`;
  } else if (offerType === 'automation') {
    offerContext = `
PONUDI IM: Web sa automatizacijom — upiti automatski u dashboard, praćenje klijenata, fakture.
KLJUČNO: Automatizujemo poslovanje, sve na jednom mjestu umjesto haosa u mejlovima i excelima.`;
  } else {
    offerContext = `
PONUDI IM: Kvalitetan web sajt prilagođen njihovom poslu — sa konkretnim funkcijama koje im trebaju.`;
  }

  const prompt = `
Ti si Marko Ivanović, osnivač WebKutak-a. Pišeš Instagram DM poruku vlasniku biznisa.

O WEBKUTAK-U: ${WEBKUTAK_INFO}

BIZNIS:
- Ime: ${business.name}
- Vrsta: ${business.profession}
- Grad: ${business.city}, ${business.country}
- Kontekst: ${business.email_context || ''}
${offerContext}

PRAVILA:
1. Max 4-6 rečenica, max 500 karaktera
2. Pomeni IME biznisa
3. Objasni KONKRETNO šta im praviš (ne generički)
4. TON: opušteno ali profesionalno, kao kolega. "Zdravo" ili "Hej", ne "Poštovani"
5. Pomeni @webkutak za radove
6. Završi sa pozivom da se jave
7. ZABRANJENO: cijene, emoji osim max 1, "ponuda/promocija/besplatno", "online prisutnost", "digitalna prisutnost"
8. Potpis: Marko Ivanović, @webkutak
9. Srpski, ijekavica za CG/BiH, ekavica za Srbiju

VRATI SAMO TEKST PORUKE.
`;

  try {
    const result = await model.generateContent(prompt);
    return result.response.text().trim().replace(/^["'"""]+|["'"""]+$/g, '').trim();
  } catch (err) {
    console.error(`   ❌ Gemini greška:`, err.message);
    if (err.message.includes('429') || err.message.includes('quota') || err.message.includes('503')) {
      console.log(`   ⏳ Čekam 30s...`);
      await sleep(30000);
      try {
        const result = await model.generateContent(prompt);
        return result.response.text().trim().replace(/^["'"""]+|["'"""]+$/g, '').trim();
      } catch (e) {}
    }
    return `Zdravo! Vidio sam ${business.name} na instagramu i primijetio da nemate svoj web sajt. Bavimo se izradom sajtova i mislim da bi vam značajno pomogao za ${business.email_context || 'privlačenje novih klijenata'}. Imamo 15+ završenih projekata, pogledajte na @webkutak. Javite se ako vas zanima. Marko Ivanović, @webkutak`;
  }
}

function generateHTML(dmList) {
  const withIG = dmList.filter(d => d.instagram).length;

  const rows = dmList.map((dm, i) => {
    const offerType = getOfferType(dm.professionId || '');
    const badge = offerType === 'saas' ? '<span class="badge saas">SaaS</span>'
                : offerType === 'automation' ? '<span class="badge auto">Auto</span>'
                : '<span class="badge web">Web</span>';

    return `
    <tr class="dm-row ${dm.instagram ? '' : 'no-ig'}" id="row-${i}">
      <td class="num">${i + 1}</td>
      <td>
        <strong>${esc(dm.name)}</strong> ${badge}
        <div class="meta">${esc(dm.profession)} · ${esc(dm.city)}, ${esc(dm.country)}</div>
      </td>
      <td>
        ${dm.instagram
          ? `<a href="${esc(dm.instagram)}" target="_blank" class="ig-link">${esc(dm.instagram.replace('https://www.instagram.com/', '@'))}</a>`
          : '<span class="no-ig-text">Nije nađen</span>'
        }
      </td>
      <td class="msg-cell">
        <div class="msg-text" id="msg-${i}">${esc(dm.message)}</div>
        <button class="copy-btn" onclick="copyMsg(${i})">📋 Kopiraj</button>
      </td>
      <td><button class="done-btn" onclick="markDone(${i})">✓</button></td>
    </tr>`;
  }).join('');

  function esc(s) { return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

  return `<!DOCTYPE html>
<html lang="sr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>WebKutak DM Lista — ${new Date().toLocaleDateString('sr-Latn')}</title>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root{--bg:#0a0a0f;--card:#14141e;--border:#252535;--text:#e4e4ee;--muted:#666680;--accent:#6c5ce7;--accent2:#a29bfe;--ok:#00b894;--pink:#E1306C;--orange:#f39c12;--blue:#3498db}
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'DM Sans',sans-serif;background:var(--bg);color:var(--text);padding:28px 32px}
    h1{font-size:26px;font-weight:700;margin-bottom:6px}
    .sub{color:var(--muted);font-size:13px;margin-bottom:24px}
    .stats{display:flex;gap:20px;margin-bottom:24px;padding:14px 18px;background:var(--card);border:1px solid var(--border);border-radius:10px;flex-wrap:wrap}
    .stat-v{font-size:22px;font-weight:700;font-family:'JetBrains Mono',monospace}
    .stat-l{font-size:10px;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;margin-top:2px}
    .prog{margin-bottom:24px}
    .prog-bar{height:5px;background:var(--border);border-radius:3px;overflow:hidden}
    .prog-fill{height:100%;background:var(--ok);border-radius:3px;transition:width .3s}
    .prog-t{font-size:11px;color:var(--muted);margin-top:4px;font-family:'JetBrains Mono',monospace}
    .badge{font-size:9px;padding:2px 6px;border-radius:3px;font-weight:600;text-transform:uppercase;margin-left:6px;vertical-align:middle}
    .badge.saas{background:rgba(243,156,18,.15);color:var(--orange);border:1px solid rgba(243,156,18,.3)}
    .badge.auto{background:rgba(52,152,219,.15);color:var(--blue);border:1px solid rgba(52,152,219,.3)}
    .badge.web{background:rgba(108,92,231,.15);color:var(--accent2);border:1px solid rgba(108,92,231,.3)}
    table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--border);border-radius:10px;overflow:hidden}
    thead th{padding:10px 14px;text-align:left;font-size:10px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.7px;border-bottom:1px solid var(--border)}
    tbody td{padding:12px 14px;border-bottom:1px solid var(--border);vertical-align:top;font-size:13px}
    tbody tr:last-child td{border-bottom:none}
    tbody tr:hover{background:rgba(255,255,255,.015)}
    .num{color:var(--muted);font-family:'JetBrains Mono',monospace;width:36px}
    .meta{font-size:11px;color:var(--muted);margin-top:2px}
    .ig-link{color:var(--pink);text-decoration:none;font-family:'JetBrains Mono',monospace;font-size:12px}
    .ig-link:hover{text-decoration:underline}
    .no-ig-text{color:var(--muted);font-size:11px}
    .msg-cell{max-width:420px}
    .msg-text{font-size:13px;line-height:1.55;padding:10px 14px;margin-bottom:8px;background:rgba(108,92,231,.07);border:1px solid rgba(108,92,231,.18);border-radius:8px;white-space:pre-wrap}
    .copy-btn{padding:5px 14px;font-size:11px;font-family:'DM Sans',sans-serif;background:var(--accent);color:#fff;border:none;border-radius:5px;cursor:pointer;font-weight:500;transition:.15s}
    .copy-btn:hover{background:var(--accent2)}.copy-btn.ok{background:var(--ok)}
    .done-btn{width:30px;height:30px;border-radius:50%;border:2px solid var(--border);background:transparent;color:var(--muted);cursor:pointer;font-size:15px;transition:.15s}
    .done-btn:hover{border-color:var(--ok);color:var(--ok)}
    tr.done{opacity:.3}tr.done .done-btn{background:var(--ok);border-color:var(--ok);color:#fff}
    tr.no-ig{opacity:.5}
    .filter-bar{display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap}
    .filter-btn{padding:5px 12px;font-size:11px;font-family:'DM Sans',sans-serif;background:transparent;border:1px solid var(--border);color:var(--muted);border-radius:5px;cursor:pointer}
    .filter-btn.active{background:var(--accent);border-color:var(--accent);color:#fff}
    .tip{margin-top:20px;padding:12px 16px;background:rgba(108,92,231,.06);border:1px solid rgba(108,92,231,.15);border-radius:8px;font-size:12px;color:var(--muted)}
    .tip b{color:var(--accent2)}
  </style>
</head>
<body>
  <h1>📸 Instagram DM Lista</h1>
  <div class="sub">${new Date().toLocaleString('sr-Latn')} · ${dmList.length} poruka · WebKutak Outreach</div>
  <div class="stats">
    <div><div class="stat-v" style="color:var(--accent2)">${dmList.length}</div><div class="stat-l">Ukupno</div></div>
    <div><div class="stat-v" style="color:var(--pink)">${withIG}</div><div class="stat-l">Sa IG</div></div>
    <div><div class="stat-v" style="color:var(--orange)">${dmList.filter(d => getOfferType(d.professionId) === 'saas').length}</div><div class="stat-l">SaaS</div></div>
    <div><div class="stat-v" style="color:var(--blue)">${dmList.filter(d => getOfferType(d.professionId) === 'automation').length}</div><div class="stat-l">Automatizacija</div></div>
    <div><div class="stat-v" style="color:var(--ok)" id="dc">0</div><div class="stat-l">Poslato</div></div>
  </div>
  <div class="prog"><div class="prog-bar"><div class="prog-fill" id="pf" style="width:0%"></div></div>
  <div class="prog-t" id="pt">0 / ${withIG} poslato</div></div>
  <div class="filter-bar">
    <button class="filter-btn active" onclick="flt('all',this)">Sve</button>
    <button class="filter-btn" onclick="flt('ig',this)">Sa IG</button>
    <button class="filter-btn" onclick="flt('saas',this)">SaaS</button>
    <button class="filter-btn" onclick="flt('auto',this)">Automatizacija</button>
    <button class="filter-btn" onclick="flt('todo',this)">Neposlato</button>
  </div>
  <table><thead><tr><th>#</th><th>Biznis</th><th>Instagram</th><th>Poruka</th><th>✓</th></tr></thead>
  <tbody id="tbody">${rows}</tbody></table>
  <div class="tip"><b>Legenda:</b> <span style="color:var(--orange)">SaaS</span> = sistem za zakazivanje, <span style="color:var(--blue)">Auto</span> = web + automatizacija, <span style="color:var(--accent2)">Web</span> = klasičan sajt</div>
  <script>
    const T=${withIG};let D=0;
    const K='dm-${new Date().toISOString().split('T')[0]}';
    try{const s=JSON.parse(localStorage.getItem(K)||'[]');s.forEach(i=>{const r=document.getElementById('row-'+i);if(r){r.classList.add('done');D++}});up()}catch(e){}
    function copyMsg(i){const t=document.getElementById('msg-'+i).innerText;navigator.clipboard.writeText(t).then(()=>{const b=document.querySelectorAll('.copy-btn')[i];b.textContent='✅ OK';b.classList.add('ok');setTimeout(()=>{b.textContent='📋 Kopiraj';b.classList.remove('ok')},2000)})}
    function markDone(i){document.getElementById('row-'+i).classList.toggle('done');save();up()}
    function save(){const s=[];document.querySelectorAll('tr.done').forEach(r=>s.push(+r.id.replace('row-','')));localStorage.setItem(K,JSON.stringify(s));D=s.length}
    function up(){document.getElementById('dc').textContent=D;document.getElementById('pf').style.width=(T>0?(D/T*100):0)+'%';document.getElementById('pt').textContent=D+' / '+T+' poslato'}
    function flt(t,b){document.querySelectorAll('.filter-btn').forEach(x=>x.classList.remove('active'));b.classList.add('active');document.querySelectorAll('.dm-row').forEach(r=>{if(t==='all')r.style.display='';else if(t==='ig')r.style.display=r.classList.contains('no-ig')?'none':'';else if(t==='todo')r.style.display=r.classList.contains('done')?'none':'';else if(t==='saas')r.style.display=r.querySelector('.saas')?'':'none';else if(t==='auto')r.style.display=r.querySelector('.auto')?'':'none'})}
  </script>
</body></html>`;
}

async function main() {
  const count = parseInt(process.argv[2]) || 20;
  console.log(`\n📸 WEBKUTAK DM PREP — ${count} poruka\n` + '─'.repeat(40));
  await database.initTables();

  const all = await database.getBusinesses({ hasWebsite: false });
  const candidates = all.filter(b => !b.email_sent);
  if (candidates.length === 0) { console.log('❌ Nema kandidata.'); process.exit(0); }
  console.log(`📋 ${candidates.length} kandidata\n`);

  const dmList = [];
  for (let i = 0; i < Math.min(count, candidates.length); i++) {
    const biz = candidates[i];
    const offerType = getOfferType(biz.profession_id || '');
    console.log(`[${i+1}/${Math.min(count,candidates.length)}] ${biz.name} (${biz.profession}) [${offerType.toUpperCase()}]`);

    let ig = biz.instagram || null;
    if (!ig) {
      ig = await findInstagram(biz.name, biz.city, biz.profession);
      if (ig) { await database.updateBusiness(biz.uid, { instagram: ig }); console.log(`   📸 ${ig}`); }
      else console.log(`   ❌ IG nije nađen`);
    } else console.log(`   📸 ${ig} (baza)`);

    console.log(`   🤖 Generišem poruku...`);
    const message = await generateDM(biz);
    console.log(`   ✅ OK (${message.length} char)`);

    dmList.push({ uid: biz.uid, name: biz.name, profession: biz.profession, professionId: biz.profession_id, city: biz.city, country: biz.country, instagram: ig, message });
    await sleep(2000);
  }

  const html = generateHTML(dmList);
  const filename = `dm-lista-${new Date().toISOString().split('T')[0]}.html`;
  const filepath = path.join(__dirname, 'data', filename);
  if (!fs.existsSync(path.join(__dirname, 'data'))) fs.mkdirSync(path.join(__dirname, 'data'));
  fs.writeFileSync(filepath, html, 'utf8');

  const withIG = dmList.filter(d => d.instagram).length;
  console.log(`\n${'═'.repeat(40)}`);
  console.log(`✅ GOTOVO! → ${filepath}`);
  console.log(`   ${dmList.length} poruka | ${withIG} sa IG | SaaS: ${dmList.filter(d=>getOfferType(d.professionId)==='saas').length} | Auto: ${dmList.filter(d=>getOfferType(d.professionId)==='automation').length}`);
  process.exit(0);
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
main().catch(err => { console.error('❌', err); process.exit(1); });
