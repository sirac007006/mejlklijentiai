# 🌐 Webkutak Outreach System

Automatizovan sistem za pronalaženje biznisa bez web sajta i slanje personalizovanih ponuda.

## Kako radi

```
1. SCRAPE  → Pretražuje biznise po profesiji i gradu
2. FILTER  → Filtrira one koji NEMAJU web sajt
3. EMAIL   → Pronalazi njihov email
4. AI      → Gemini generiše personalizovan mejl za svaki biznis
5. SEND    → Šalje mejl
6. REPLY   → Čita odgovore, AI odgovara automatski
7. STATS   → Prati statistiku i konverzije
```

## Potrebno

- Node.js 18+
- Gmail nalog sa App Password
- Gemini API ključ (besplatan)
- SerpAPI ključ (opcionalno, 100 pretraga/mj besplatno)

## Setup

### 1. Instaliraj zavisnosti
```bash
cd webkutak-outreach
npm install
```

### 2. Podesi .env fajl

Otvori `.env` i popuni:

```env
GEMINI_API_KEY=tvoj-gemini-kljuc
SERPAPI_KEY=tvoj-serpapi-kljuc        # Opcionalno ali preporučeno
SMTP_EMAIL=tvoj-email@gmail.com
SMTP_PASSWORD=tvoj-app-password       # NE glavna lozinka!
IMAP_USER=tvoj-email@gmail.com
IMAP_PASSWORD=tvoj-app-password
COMPANY_PHONE=+382XXXXXXXXX
COMPANY_CONTACT_NAME=Marko
```

### 3. Gmail App Password

1. Idi na https://myaccount.google.com/security
2. Uključi **2-Step Verification** ako nije
3. Idi na **App Passwords**
4. Napravi novu za "Mail"
5. Kopiraj 16-cifrenu lozinku u `.env`

### 4. SerpAPI (opcionalno ali preporučeno)

1. Registruj se na https://serpapi.com
2. Besplatan plan = 100 pretraga mjesečno
3. Kopiraj API ključ u `.env`

## Korišćenje

### Brzi start
```bash
# 1. Pretraži frizere u Podgorici
node index.js scrape frizeri "Crna Gora" Podgorica

# 2. Pogledaj šta je pronađeno
node index.js list no-website

# 3. Pregledaj kako bi mejl izgledao (bez slanja)
node index.js preview

# 4. Pošalji mejlove (5 za probu)
node index.js send 5

# 5. Provjeri odgovore
node index.js check-replies

# 6. Statistika
node index.js stats
```

### Sve komande
```bash
# SCRAPING
node index.js scrape <profesija> <drzava> <grad>
node index.js scrape-city <drzava> <grad>        # Sve profesije za grad
node index.js scrape-country <drzava>             # Svi gradovi u državi
node index.js scrape-all                          # SVE

# EMAIL
node index.js send [limit]                        # Pošalji batch
node index.js send-one <business_id>              # Pošalji jednom
node index.js preview [business_id]               # Preview bez slanja
node index.js check-replies                       # Čitaj odgovore

# STATISTIKA
node index.js stats                               # Statistika
node index.js conversations                       # Aktivne konverzacije
node index.js export                              # CSV export

# LISTING
node index.js list                                # Svi biznisi
node index.js list no-website                     # Bez sajta
node index.js list waiting                        # Čekaju mejl
node index.js list sent                           # Poslati mejlovi
node index.js list responded                      # Odgovorili
node index.js list interested                     # Zainteresovani

# RUČNO DODAVANJE
node index.js add "Pet Shop Šapica" pet_shopovi Podgorica "Crna Gora" info@sapica.me

# AUTOMATSKI REŽIM
node index.js auto                                # Sve odjednom
node index.js cron                                # Background servis
```

### Profesije
```
frizeri, restorani, kafici, brza_hrana, teretane,
taxi, apoteke, privatne_klinike, pet_shopovi,
oftalmolozi, dermatolozi, stomatolozi, pedijatri,
privatni_vozaci, vinarije, agencije, kozmeticarke,
noktarke, sminkerke, cvjecare, pekare,
automehanicari, fotografi, advokati, racunovodje,
elektricari, prodavnice, skoleplesne, autoskole
```

### Države i gradovi
- **Crna Gora**: Podgorica, Nikšić, Budva, Kotor, Bar, Herceg Novi...
- **Srbija**: Beograd, Novi Sad, Niš, Kragujevac...
- **BiH**: Sarajevo, Banja Luka, Tuzla, Mostar...
- **Hrvatska**: Zagreb, Split, Rijeka, Dubrovnik...

## Struktura fajlova

```
webkutak-outreach/
├── index.js              # CLI komande
├── .env                  # Konfiguracija (NE commituj!)
├── src/
│   ├── database.js       # JSON baza podataka
│   ├── scraper.js        # Pretraga biznisa
│   ├── ai-engine.js      # Gemini AI za mejlove
│   ├── emailer.js        # Slanje/primanje mejlova
│   ├── professions.js    # Profesije i gradovi
│   └── stats.js          # Statistika
├── data/
│   ├── businesses.json   # Pronađeni biznisi
│   ├── emails_log.json   # Log poslatih mejlova
│   └── conversations.json # Konverzacije
└── README.md
```

## Savjeti

1. **Kreni polako** - prvo testiraj sa `preview` da vidiš mejlove
2. **Pošalji 5-10 dnevno** za početak dok ne vidiš rezultate
3. **Prati statistiku** redovno da vidiš koji profesiji/gradovi reaguju
4. **Personalizacija je ključ** - zato koristimo AI za svaki mejl posebno
5. **Ne spamuj** - 30 mejlova dnevno max, sa pauzama između

## Napomene

- Sistem koristi JSON fajlove za skladištenje (dovoljno za ovu namjenu)
- Svaki mejl je jedinstven jer ga generiše Gemini AI
- Duplikat zaštita - isti biznis neće dobiti mejl dva puta
- Automatski odgovara na mejlove klijenata koji odgovore
