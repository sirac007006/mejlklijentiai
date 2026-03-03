// src/stats.js - Statistika (PostgreSQL verzija)
const database = require('./database');

async function printStats() {
  const stats = await database.getStats();

  console.log('\n' + '='.repeat(60));
  console.log('📊 WEBKUTAK OUTREACH - STATISTIKA');
  console.log('='.repeat(60));

  const o = stats.overview;
  console.log('\n📈 PREGLED:');
  console.log(`   Ukupno pronađeno:   ${o.totalFound}`);
  console.log(`   Bez sajta:          ${o.withoutWebsite}`);
  console.log(`   Sa email-om:        ${o.withEmail}`);
  console.log(`   Mejlova poslato:    ${o.emailsSent}`);
  console.log(`   Odgovorilo:         ${o.responded}`);
  console.log(`   Zainteresovano:     ${o.interested}`);
  console.log(`   Response rate:      ${o.responseRate}%`);
  console.log(`   Conversion rate:    ${o.conversionRate}%`);
  console.log(`   Aktivne konvo:      ${stats.activeConversations}`);
  console.log(`   Konvertovano:       ${stats.convertedConversations}`);

  console.log('\n🌍 PO DRŽAVAMA:');
  stats.byCountry.forEach(c => {
    console.log(`   ${c.country}: ${c.found} pronađeno, ${c.emailed} mejlova, ${c.responded} odgovora`);
  });

  console.log('\n💼 PO PROFESIJAMA (top 10):');
  stats.byProfession.slice(0, 10).forEach(p => {
    const rate = p.emailed > 0 ? ((p.responded / p.emailed) * 100).toFixed(0) : 0;
    console.log(`   ${p.profession}: ${p.found} pronađeno, ${p.emailed} mejlova, ${p.responded} odgovora (${rate}%)`);
  });

  console.log('\n🏙️ PO GRADOVIMA (top 10):');
  stats.byCity.slice(0, 10).forEach(c => {
    console.log(`   ${c.city} (${c.country}): ${c.found} pronađeno, ${c.emailed} mejlova`);
  });

  console.log('\n' + '='.repeat(60));
  return stats;
}

async function printConversations() {
  const all = await database.getConversations();
  const active = all.filter(c => c.status === 'active');
  const converted = all.filter(c => c.status === 'converted');
  const closed = all.filter(c => c.status === 'closed');

  console.log('\n' + '='.repeat(60));
  console.log('💬 KONVERZACIJE');
  console.log('='.repeat(60));

  if (converted.length > 0) {
    console.log('\n✅ ZAINTERESOVANI:');
    converted.forEach(c => console.log(`   🎉 ${c.business_name} (${c.city}) - ${c.email}`));
  }

  if (active.length > 0) {
    console.log('\n🔄 AKTIVNE:');
    active.forEach(c => console.log(`   📧 ${c.business_name} (${c.city}) - ${c.email} [${c.message_count} poruka]`));
  }

  if (closed.length > 0) {
    console.log(`\n❌ ZATVORENE: ${closed.length}`);
  }

  console.log('\n' + '='.repeat(60));
}

async function exportToCSV() {
  const businesses = await database.getBusinesses();
  const fs = require('fs');
  const path = require('path');

  const header = 'ID,Ime,Profesija,Grad,Država,Email,Ima_Sajt,Mejl_Poslat,Odgovorio,Zainteresovan\n';
  const rows = businesses.map(b =>
    `"${b.uid}","${b.name}","${b.profession}","${b.city}","${b.country}","${b.email || ''}",${b.has_website},${b.email_sent},${b.responded},${b.interested ?? ''}`
  ).join('\n');

  const filename = path.join(__dirname, '..', 'data', `export_${new Date().toISOString().split('T')[0]}.csv`);
  fs.writeFileSync(filename, header + rows, 'utf8');
  console.log(`📄 CSV eksportovan: ${filename}`);
  return filename;
}

module.exports = { printStats, printConversations, exportToCSV };
