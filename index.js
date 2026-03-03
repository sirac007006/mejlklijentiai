// index.js - Glavni ulaz - CLI komande
const { scrapeBusinesses, scrapeCountry, scrapeAll } = require('./src/scraper');
const { sendBatchEmails, sendOutreachEmail, checkForReplies } = require('./src/emailer');
const { printStats, printConversations, exportToCSV } = require('./src/stats');
const { generateFirstEmail } = require('./src/ai-engine');
const database = require('./src/database');
const { PROFESSIONS, CITIES } = require('./src/professions');

require('dotenv').config({ override: true });

const args = process.argv.slice(2);
const command = args[0];

async function main() {
  console.log('🌐 WEBKUTAK OUTREACH SYSTEM v1.0');
  console.log('─'.repeat(40));
  
  switch (command) {
    
    // ==========================================
    // SCRAPING KOMANDE
    // ==========================================
    case 'scrape': {
      // node index.js scrape <profesija> <drzava> <grad>
      // node index.js scrape frizeri "Crna Gora" Podgorica
      const profId = args[1];
      const country = args[2];
      const city = args[3];
      
      if (!profId || !country || !city) {
        console.log('Upotreba: node index.js scrape <profesija_id> <drzava> <grad>');
        console.log('\nDostupne profesije:');
        PROFESSIONS.forEach(p => console.log(`  ${p.id} - ${p.name}`));
        console.log('\nDostupne države:', Object.keys(CITIES).join(', '));
        return;
      }
      
      await scrapeBusinesses(profId, country, city);
      break;
    }
    
    case 'scrape-city': {
      // node index.js scrape-city <drzava> <grad>
      // Scrape SVE profesije za jedan grad
      const country = args[1];
      const city = args[2];
      
      if (!country || !city) {
        console.log('Upotreba: node index.js scrape-city <drzava> <grad>');
        return;
      }
      
      for (const prof of PROFESSIONS) {
        await scrapeBusinesses(prof.id, country, city);
        await sleep(5000);
      }
      break;
    }
    
    case 'scrape-country': {
      // node index.js scrape-country "Crna Gora"
      const country = args[1];
      if (!country) {
        console.log('Upotreba: node index.js scrape-country <drzava>');
        console.log('Dostupne:', Object.keys(CITIES).join(', '));
        return;
      }
      await scrapeCountry(country);
      break;
    }
    
    case 'scrape-all': {
      // node index.js scrape-all
      await scrapeAll();
      break;
    }
    
    // ==========================================
    // EMAIL KOMANDE
    // ==========================================
    case 'send': {
      // node index.js send [limit]
      const limit = parseInt(args[1]) || undefined;
      await sendBatchEmails(limit);
      break;
    }
    
    case 'send-one': {
      const bizId = args[1];
      if (!bizId) {
        console.log('Upotreba: node index.js send-one <business_uid>');
        return;
      }
      const business = await database.getBusinessByUid(bizId);
      if (!business) {
        console.log('Biznis nije pronađen!');
        return;
      }
      await sendOutreachEmail(business);
      break;
    }
    
    case 'preview': {
      const bizId = args[1];
      if (!bizId) {
        const waiting = await database.getBusinessesWithoutWebsite();
        if (waiting.length === 0) {
          console.log('Nema biznisa koji čekaju mejl.');
          return;
        }
        const biz = waiting[0];
        console.log(`\nPreview mejla za: ${biz.name} (${biz.profession}, ${biz.city})`);
        const email = await generateFirstEmail(biz);
        console.log(`\nSubject: ${email.subject}`);
        console.log('─'.repeat(40));
        console.log(email.body);
        return;
      }
      
      const business = await database.getBusinessByUid(bizId);
      if (!business) {
        console.log('Biznis nije pronađen!');
        return;
      }
      console.log(`\nPreview mejla za: ${business.name} (${business.profession}, ${business.city})`);
      const email = await generateFirstEmail(business);
      console.log(`\nSubject: ${email.subject}`);
      console.log('─'.repeat(40));
      console.log(email.body);
      break;
    }
    
    case 'check-replies': {
      // node index.js check-replies
      await checkForReplies();
      break;
    }
    
    // ==========================================
    // STATISTIKA KOMANDE
    // ==========================================
    case 'stats': {
      printStats();
      break;
    }
    
    case 'conversations': {
      printConversations();
      break;
    }
    
    case 'export': {
      exportToCSV();
      break;
    }
    
    // ==========================================
    // LISTING KOMANDE
    // ==========================================
    case 'list': {
      // node index.js list [filter]
      const filter = args[1];
      await database.connect();
      
      let filtered;
      if (filter === 'no-website') filtered = await database.getBusinesses({ hasWebsite: false });
      else if (filter === 'no-email') filtered = await database.getBusinesses({ noEmail: true });
      else if (filter === 'waiting') filtered = await database.getBusinessesWithoutWebsite();
      else if (filter === 'sent') filtered = await database.getBusinesses({ emailSent: true });
      else if (filter === 'responded') filtered = await database.getBusinesses({ responded: true });
      else if (filter === 'interested') filtered = await database.getBusinesses({ interested: true });
      else filtered = await database.getBusinesses();

      console.log(`\n📋 Biznisi (${filter || 'svi'}): ${filtered.length} rezultata\n`);

      filtered.slice(0, 50).forEach((b, i) => {
        console.log(`${i + 1}. [${b.uid}] ${b.name}`);
        console.log(`   ${b.profession} | ${b.city}, ${b.country}`);
        console.log(`   Web: ${b.has_website ? '✅' : '❌'} | Email: ${b.email || '❌'} | Sent: ${b.email_sent ? '✅' : '❌'} | Responded: ${b.responded ? '✅' : '❌'}`);
      });

      if (filtered.length > 50) console.log(`\n... i još ${filtered.length - 50} rezultata`);
      break;
    }
    
    case 'professions': {
      console.log('\n📋 Dostupne profesije:\n');
      PROFESSIONS.forEach(p => {
        console.log(`  ${p.id.padEnd(20)} ${p.name}`);
      });
      break;
    }
    
    case 'cities': {
      console.log('\n🏙️ Dostupni gradovi:\n');
      Object.entries(CITIES).forEach(([country, cities]) => {
        console.log(`  ${country}: ${cities.join(', ')}`);
      });
      break;
    }
    
    // ==========================================
    // AUTOMATSKI REŽIM
    // ==========================================
    case 'auto': {
      // node index.js auto
      // Pokreni sve automatski: scrape → send → check replies
      console.log('🚀 Automatski režim pokrenut!\n');
      
      // 1. Scrape Crnu Goru prvo (prioritet)
      console.log('FAZA 1: Scraping...');
      await scrapeCountry('Crna Gora');
      
      // 2. Pošalji mejlove onima bez sajta
      console.log('\nFAZA 2: Slanje mejlova...');
      await sendBatchEmails();
      
      // 3. Provjeri odgovore
      console.log('\nFAZA 3: Provjera odgovora...');
      await checkForReplies();
      
      // 4. Statistika
      console.log('\nFAZA 4: Statistika...');
      printStats();
      
      break;
    }
    
    // ==========================================
    // CRON REŽIM - pokreni kao background servis
    // ==========================================
    case 'cron': {
      // node index.js cron
      const { CronJob } = require('cron');
      
      console.log('⏰ Cron režim pokrenut! Sistem radi u pozadini.\n');
      
      // Svako jutro u 9:00 - scrape i pošalji mejlove
      const morningJob = new CronJob('0 9 * * *', async () => {
        console.log('\n⏰ Jutarnji zadatak pokrenut...');
        // Rotiraj između država svaki dan
        const day = new Date().getDay();
        const countries = Object.keys(CITIES);
        const todayCountry = countries[day % countries.length];
        
        await scrapeCountry(todayCountry);
        await sendBatchEmails();
        printStats();
      });
      
      // Svakih 2 sata - provjeri odgovore
      const replyCheckJob = new CronJob('0 */2 * * *', async () => {
        console.log('\n⏰ Provjera odgovora...');
        await checkForReplies();
      });
      
      morningJob.start();
      replyCheckJob.start();
      
      console.log('Zakazani zadaci:');
      console.log('  📧 Scrape + Send: svaki dan u 9:00');
      console.log('  📥 Check replies: svaka 2 sata');
      console.log('\nPritisni Ctrl+C za prekid.');
      
      // Drži proces živim
      process.on('SIGINT', () => {
        console.log('\n👋 Zaustavljam cron...');
        morningJob.stop();
        replyCheckJob.stop();
        process.exit(0);
      });
      
      break;
    }
    
    case 'test-connection': {
      // node index.js test-connection
      const { testConnection } = require('./src/emailer');
      await testConnection();
      break;
    }

    case 'init-db': {
      // node index.js init-db
      console.log('🗄️ Inicijalizujem bazu podataka...');
      await database.initTables();
      console.log('✅ Tabele kreirane!');
      break;
    }

    case 'dashboard': {
      // node index.js dashboard
      console.log('🌐 Pokrećem dashboard...');
      require('./server');
      return; // Ne završavaj process
    }
    
    // ==========================================
    // MANUELNO DODAVANJE BIZNISA
    // ==========================================
    case 'add': {
      // node index.js add "Pet Shop Šapica" "pet_shopovi" "Podgorica" "Crna Gora" "info@sapica.me"
      const [_, name, profId, city, country, email] = args;
      if (!name || !profId || !city || !country) {
        console.log('Upotreba: node index.js add <ime> <profesija_id> <grad> <drzava> [email]');
        return;
      }
      
      const profession = PROFESSIONS.find(p => p.id === profId);
      if (!profession) {
        console.log('Nepoznata profesija! Koristi "node index.js professions" za listu.');
        return;
      }
      
      const result = await database.addBusiness({
        name,
        profession: profession.name,
        professionId: profession.id,
        city,
        country,
        email: email || null,
        hasWebsite: false,
        emailContext: profession.emailContext,
        suggestedFeatures: profession.suggestedFeatures
      });
      
      if (result.added) {
        console.log(`✅ Dodat: ${name} (${profession.name}, ${city})`);
        console.log(`   UID: ${result.business.uid}`);
      } else {
        console.log(`⚠️  Već postoji: ${name}`);
      }
      break;
    }
    
    // ==========================================
    // POMOĆ
    // ==========================================
    default: {
      console.log(`
📖 DOSTUPNE KOMANDE:

SCRAPING:
  node index.js scrape <profesija> <drzava> <grad>    Pretraži biznise
  node index.js scrape-city <drzava> <grad>            Sve profesije za grad
  node index.js scrape-country <drzava>                Svi gradovi u državi
  node index.js scrape-all                             Sve države i gradovi

EMAIL:
  node index.js send [limit]                           Pošalji mejlove (batch)
  node index.js send-one <id>                          Pošalji jednom biznisu
  node index.js preview [id]                           Prikaži mejl bez slanja
  node index.js check-replies                          Provjeri odgovore

STATISTIKA:
  node index.js stats                                  Prikaži statistiku
  node index.js conversations                          Prikaži konverzacije
  node index.js export                                 Eksportuj u CSV

LISTING:
  node index.js list [filter]                          Lista biznisa
    Filteri: no-website, no-email, waiting, sent, responded, interested
  node index.js professions                            Lista profesija
  node index.js cities                                 Lista gradova

MANUELNO:
  node index.js add <ime> <prof> <grad> <drzava> [email]  Dodaj biznis ručno

AUTOMATSKI:
  node index.js auto                                   Pokreni sve faze
  node index.js cron                                   Pokreni kao servis
  node index.js test-connection                        Testiraj Gmail OAuth2

PRIMJERI:
  node index.js scrape frizeri "Crna Gora" Podgorica
  node index.js scrape-city "Crna Gora" Podgorica
  node index.js send 10
  node index.js preview
  node index.js list waiting
  node index.js stats
      `);
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

main().catch(err => {
  console.error('❌ Fatalna greška:', err);
  process.exit(1);
});
