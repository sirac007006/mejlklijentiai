// src/database.js - PostgreSQL baza podataka
const pg = require('pg');
require('dotenv').config({ override: true });

// ============================================
// KONEKCIJA
// ============================================
const db = new pg.Client({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  ssl: { rejectUnauthorized: false },
});

let isConnected = false;

async function connect() {
  if (isConnected) return;
  try {
    await db.connect();
    isConnected = true;
    console.log('✅ PostgreSQL konekcija uspješna');
  } catch (err) {
    console.error('❌ PostgreSQL greška:', err.message);
    throw err;
  }
}

// ============================================
// KREIRANJE TABELA
// ============================================
async function initTables() {
  await connect();

  // 1. BUSINESSES - svi pronađeni biznisi
  await db.query(`
    CREATE TABLE IF NOT EXISTS businesses (
      id SERIAL PRIMARY KEY,
      uid TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      profession TEXT NOT NULL,
      profession_id TEXT NOT NULL,
      city TEXT NOT NULL,
      country TEXT NOT NULL,
      address TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT,
      all_emails TEXT[] DEFAULT '{}',
      has_website BOOLEAN DEFAULT FALSE,
      website_url TEXT,
      rating NUMERIC(2,1),
      reviews INTEGER DEFAULT 0,
      email_context TEXT DEFAULT '',
      suggested_features TEXT DEFAULT '',
      facebook TEXT,
      instagram TEXT,
      all_phones TEXT[] DEFAULT '{}',
      email_sent BOOLEAN DEFAULT FALSE,
      email_sent_at TIMESTAMPTZ,
      email_subject TEXT,
      responded BOOLEAN DEFAULT FALSE,
      responded_at TIMESTAMPTZ,
      interested BOOLEAN,
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 2. EMAILS_LOG - log svih poslatih mejlova (sprečava duplo slanje)
  await db.query(`
    CREATE TABLE IF NOT EXISTS emails_log (
      id SERIAL PRIMARY KEY,
      business_uid TEXT REFERENCES businesses(uid),
      business_name TEXT NOT NULL,
      to_email TEXT NOT NULL,
      subject TEXT,
      body TEXT,
      message_id TEXT,
      status TEXT DEFAULT 'sent',
      error TEXT,
      sent_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 3. CONVERSATIONS - praćenje odgovora/konverzacija
  await db.query(`
    CREATE TABLE IF NOT EXISTS conversations (
      id SERIAL PRIMARY KEY,
      uid TEXT UNIQUE NOT NULL,
      business_uid TEXT REFERENCES businesses(uid),
      business_name TEXT NOT NULL,
      email TEXT NOT NULL,
      profession TEXT,
      city TEXT,
      country TEXT,
      status TEXT DEFAULT 'active' CHECK (status IN ('active', 'closed', 'converted')),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 4. MESSAGES - pojedinačne poruke u konverzaciji
  await db.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      conversation_uid TEXT REFERENCES conversations(uid),
      sender TEXT NOT NULL CHECK (sender IN ('us', 'client')),
      subject TEXT,
      body TEXT NOT NULL,
      sentiment TEXT,
      analysis JSONB,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 5. STATS_SNAPSHOTS - dnevni snimci statistike
  await db.query(`
    CREATE TABLE IF NOT EXISTS stats_snapshots (
      id SERIAL PRIMARY KEY,
      date DATE UNIQUE DEFAULT CURRENT_DATE,
      total_found INTEGER DEFAULT 0,
      without_website INTEGER DEFAULT 0,
      emails_sent INTEGER DEFAULT 0,
      responded INTEGER DEFAULT 0,
      interested INTEGER DEFAULT 0,
      not_interested INTEGER DEFAULT 0,
      data JSONB,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // Indeksi za performanse
  await db.query(`CREATE INDEX IF NOT EXISTS idx_businesses_email ON businesses(email);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_businesses_profession ON businesses(profession_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_businesses_city ON businesses(city);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_businesses_country ON businesses(country);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_businesses_email_sent ON businesses(email_sent);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_businesses_has_website ON businesses(has_website);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_conversations_email ON conversations(email);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_emails_log_sent_at ON emails_log(sent_at);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_messages_convo ON messages(conversation_uid);`);

  console.log('✅ Sve tabele kreirane');
}

// ============================================
// BUSINESSES CRUD
// ============================================
async function addBusiness(business) {
  await connect();
  const uid = `biz_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

  // Provjeri duplikat
  const existing = await db.query(
    `SELECT uid FROM businesses WHERE LOWER(name) = LOWER($1) AND LOWER(city) = LOWER($2)`,
    [business.name, business.city]
  );

  if (existing.rows.length > 0) {
    return { added: false, reason: 'already_exists', business: existing.rows[0] };
  }

  const result = await db.query(`
    INSERT INTO businesses (uid, name, profession, profession_id, city, country, address, phone, email, all_emails, has_website, website_url, rating, reviews, email_context, suggested_features, facebook, instagram, all_phones)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
    RETURNING *
  `, [
    uid, business.name, business.profession, business.professionId,
    business.city, business.country, business.address || '',
    business.phone || '', business.email || null,
    business.allEmails || [], business.hasWebsite || false,
    business.websiteUrl || null, business.rating || null,
    business.reviews || 0, business.emailContext || '',
    business.suggestedFeatures || '',
    business.facebook || null, business.instagram || null,
    business.allPhones || []
  ]);

  return { added: true, business: result.rows[0] };
}

async function updateBusiness(uid, updates) {
  await connect();
  const setClauses = [];
  const values = [];
  let i = 1;

  // Eksplicitno mapiranje - izbjegava camelCase/snake_case probleme
  const columnMap = {
    name: 'name', profession: 'profession', city: 'city', country: 'country',
    address: 'address', phone: 'phone', email: 'email',
    hasWebsite: 'has_website', has_website: 'has_website',
    websiteUrl: 'website_url', website_url: 'website_url',
    emailSent: 'email_sent', email_sent: 'email_sent',
    emailSentAt: 'email_sent_at', email_sent_at: 'email_sent_at',
    emailSubject: 'email_subject', email_subject: 'email_subject',
    responded: 'responded',
    respondedAt: 'responded_at', responded_at: 'responded_at',
    interested: 'interested', notes: 'notes',
    facebook: 'facebook', instagram: 'instagram',
    rating: 'rating', reviews: 'reviews'
  };

  for (const [key, val] of Object.entries(updates)) {
    const col = columnMap[key];
    if (!col) continue; // Ignorisi nepoznate kolone
    setClauses.push(`${col} = $${i}`);
    values.push(val);
    i++;
  }

  if (setClauses.length === 0) return null;

  setClauses.push(`updated_at = NOW()`);
  values.push(uid);

  const result = await db.query(
    `UPDATE businesses SET ${setClauses.join(', ')} WHERE uid = $${i} RETURNING *`,
    values
  );

  return result.rows[0] || null;
}

async function getBusinesses(filters = {}) {
  await connect();
  let where = [];
  let values = [];
  let i = 1;

  if (filters.hasWebsite !== undefined) { where.push(`has_website = $${i++}`); values.push(filters.hasWebsite); }
  if (filters.emailSent !== undefined) { where.push(`email_sent = $${i++}`); values.push(filters.emailSent); }
  if (filters.responded !== undefined) { where.push(`responded = $${i++}`); values.push(filters.responded); }
  if (filters.interested !== undefined) { where.push(`interested = $${i++}`); values.push(filters.interested); }
  if (filters.country) { where.push(`country = $${i++}`); values.push(filters.country); }
  if (filters.city) { where.push(`city = $${i++}`); values.push(filters.city); }
  if (filters.professionId) { where.push(`profession_id = $${i++}`); values.push(filters.professionId); }
  if (filters.hasEmail) { where.push(`email IS NOT NULL`); }
  if (filters.noEmail) { where.push(`email IS NULL`); }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const result = await db.query(`SELECT * FROM businesses ${whereClause} ORDER BY created_at DESC`, values);
  return result.rows;
}

async function getBusinessByUid(uid) {
  await connect();
  const result = await db.query(`SELECT * FROM businesses WHERE uid = $1`, [uid]);
  return result.rows[0] || null;
}

async function getBusinessesWithoutWebsite() {
  await connect();
  const result = await db.query(
    `SELECT * FROM businesses WHERE has_website = FALSE AND email IS NOT NULL AND email_sent = FALSE ORDER BY created_at`
  );
  return result.rows;
}

async function isAlreadyContacted(name, city) {
  await connect();
  const result = await db.query(
    `SELECT 1 FROM businesses WHERE LOWER(name) = LOWER($1) AND LOWER(city) = LOWER($2) AND email_sent = TRUE`,
    [name, city]
  );
  return result.rows.length > 0;
}

// ============================================
// EMAIL LOG
// ============================================
async function logEmail(data) {
  await connect();
  await db.query(`
    INSERT INTO emails_log (business_uid, business_name, to_email, subject, body, message_id, status, error)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
  `, [data.businessId, data.businessName, data.to, data.subject, data.body, data.messageId || null, data.status, data.error || null]);
}

async function getTodayEmailCount() {
  await connect();
  const result = await db.query(
    `SELECT COUNT(*) as count FROM emails_log WHERE sent_at::date = CURRENT_DATE AND status = 'sent'`
  );
  return parseInt(result.rows[0].count);
}

async function getEmailsLog(limit = 100) {
  await connect();
  const result = await db.query(
    `SELECT * FROM emails_log ORDER BY sent_at DESC LIMIT $1`, [limit]
  );
  return result.rows;
}

// ============================================
// CONVERSATIONS
// ============================================
async function addConversation(data) {
  await connect();
  const uid = `convo_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

  await db.query(`
    INSERT INTO conversations (uid, business_uid, business_name, email, profession, city, country)
    VALUES ($1,$2,$3,$4,$5,$6,$7)
  `, [uid, data.businessId, data.businessName, data.email, data.profession, data.city, data.country]);

  // Dodaj prvu poruku
  if (data.messages && data.messages.length > 0) {
    const msg = data.messages[0];
    await db.query(`
      INSERT INTO messages (conversation_uid, sender, subject, body)
      VALUES ($1,$2,$3,$4)
    `, [uid, msg.from, msg.subject || null, msg.text]);
  }

  return uid;
}

async function getConversations(status = null) {
  await connect();
  let query = `
    SELECT c.*, 
      (SELECT COUNT(*) FROM messages m WHERE m.conversation_uid = c.uid) as message_count,
      (SELECT body FROM messages m WHERE m.conversation_uid = c.uid ORDER BY m.created_at DESC LIMIT 1) as last_message,
      (SELECT sender FROM messages m WHERE m.conversation_uid = c.uid ORDER BY m.created_at DESC LIMIT 1) as last_sender,
      (SELECT created_at FROM messages m WHERE m.conversation_uid = c.uid ORDER BY m.created_at DESC LIMIT 1) as last_message_at
    FROM conversations c
  `;

  if (status) {
    query += ` WHERE c.status = $1`;
    const result = await db.query(query + ` ORDER BY c.updated_at DESC`, [status]);
    return result.rows;
  }

  const result = await db.query(query + ` ORDER BY c.updated_at DESC`);
  return result.rows;
}

async function findConversationByEmail(email) {
  await connect();
  const result = await db.query(
    `SELECT * FROM conversations WHERE LOWER(email) = LOWER($1) AND status != 'closed' ORDER BY created_at DESC LIMIT 1`,
    [email]
  );
  return result.rows[0] || null;
}

async function updateConversation(uid, updates) {
  await connect();
  const setClauses = [];
  const values = [];
  let i = 1;

  if (updates.status) { setClauses.push(`status = $${i++}`); values.push(updates.status); }
  setClauses.push(`updated_at = NOW()`);
  values.push(uid);

  await db.query(
    `UPDATE conversations SET ${setClauses.join(', ')} WHERE uid = $${i} RETURNING *`,
    values
  );

  // Dodaj nove poruke
  if (updates.messages) {
    for (const msg of updates.messages) {
      if (msg._new) {
        await db.query(`
          INSERT INTO messages (conversation_uid, sender, subject, body, sentiment, analysis)
          VALUES ($1,$2,$3,$4,$5,$6)
        `, [uid, msg.from, msg.subject || null, msg.text, msg.sentiment || null, msg.analysis ? JSON.stringify(msg.analysis) : null]);
      }
    }
  }
}

async function getConversationMessages(conversationUid) {
  await connect();
  const result = await db.query(
    `SELECT * FROM messages WHERE conversation_uid = $1 ORDER BY created_at ASC`,
    [conversationUid]
  );
  return result.rows;
}

// ============================================
// STATISTIKA
// ============================================
async function getStats() {
  await connect();

  const overview = await db.query(`
    SELECT
      COUNT(*) as total_found,
      COUNT(*) FILTER (WHERE has_website = FALSE) as without_website,
      COUNT(*) FILTER (WHERE email IS NOT NULL) as with_email,
      COUNT(*) FILTER (WHERE email_sent = TRUE) as emails_sent,
      COUNT(*) FILTER (WHERE responded = TRUE) as responded,
      COUNT(*) FILTER (WHERE interested = TRUE) as interested,
      COUNT(*) FILTER (WHERE interested = FALSE) as not_interested
    FROM businesses
  `);

  const byCountry = await db.query(`
    SELECT country,
      COUNT(*) as found,
      COUNT(*) FILTER (WHERE email_sent = TRUE) as emailed,
      COUNT(*) FILTER (WHERE responded = TRUE) as responded,
      COUNT(*) FILTER (WHERE interested = TRUE) as interested
    FROM businesses GROUP BY country ORDER BY found DESC
  `);

  const byProfession = await db.query(`
    SELECT profession,
      COUNT(*) as found,
      COUNT(*) FILTER (WHERE email_sent = TRUE) as emailed,
      COUNT(*) FILTER (WHERE responded = TRUE) as responded,
      COUNT(*) FILTER (WHERE interested = TRUE) as interested
    FROM businesses GROUP BY profession ORDER BY found DESC
  `);

  const byCity = await db.query(`
    SELECT city, country,
      COUNT(*) as found,
      COUNT(*) FILTER (WHERE email_sent = TRUE) as emailed,
      COUNT(*) FILTER (WHERE responded = TRUE) as responded,
      COUNT(*) FILTER (WHERE interested = TRUE) as interested
    FROM businesses GROUP BY city, country ORDER BY found DESC LIMIT 20
  `);

  const recentEmails = await db.query(`
    SELECT * FROM emails_log ORDER BY sent_at DESC LIMIT 10
  `);

  const activeConvos = await db.query(`
    SELECT COUNT(*) as count FROM conversations WHERE status = 'active'
  `);

  const convertedConvos = await db.query(`
    SELECT COUNT(*) as count FROM conversations WHERE status = 'converted'
  `);

  const dailyActivity = await db.query(`
    SELECT sent_at::date as date, COUNT(*) as count
    FROM emails_log WHERE status = 'sent'
    GROUP BY sent_at::date ORDER BY date DESC LIMIT 30
  `);

  const o = overview.rows[0];
  return {
    overview: {
      totalFound: parseInt(o.total_found),
      withoutWebsite: parseInt(o.without_website),
      withEmail: parseInt(o.with_email),
      emailsSent: parseInt(o.emails_sent),
      responded: parseInt(o.responded),
      interested: parseInt(o.interested),
      notInterested: parseInt(o.not_interested),
      responseRate: o.emails_sent > 0 ? ((o.responded / o.emails_sent) * 100).toFixed(1) : '0.0',
      conversionRate: o.responded > 0 ? ((o.interested / o.responded) * 100).toFixed(1) : '0.0'
    },
    byCountry: byCountry.rows,
    byProfession: byProfession.rows,
    byCity: byCity.rows,
    recentEmails: recentEmails.rows,
    activeConversations: parseInt(activeConvos.rows[0].count),
    convertedConversations: parseInt(convertedConvos.rows[0].count),
    dailyActivity: dailyActivity.rows
  };
}

async function saveStatsSnapshot() {
  await connect();
  const stats = await getStats();
  await db.query(`
    INSERT INTO stats_snapshots (date, total_found, without_website, emails_sent, responded, interested, not_interested, data)
    VALUES (CURRENT_DATE, $1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (date) DO UPDATE SET
      total_found = $1, without_website = $2, emails_sent = $3,
      responded = $4, interested = $5, not_interested = $6, data = $7
  `, [
    stats.overview.totalFound, stats.overview.withoutWebsite,
    stats.overview.emailsSent, stats.overview.responded,
    stats.overview.interested, stats.overview.notInterested,
    JSON.stringify(stats)
  ]);
}

// ============================================
// SEARCH - pretraga biznisa
// ============================================
async function searchBusinesses(query) {
  await connect();
  const result = await db.query(`
    SELECT * FROM businesses
    WHERE name ILIKE $1 OR city ILIKE $1 OR profession ILIKE $1 OR email ILIKE $1
    ORDER BY created_at DESC LIMIT 50
  `, [`%${query}%`]);
  return result.rows;
}

// ============================================
// DASHBOARD SPECIFIC QUERIES
// ============================================
async function getRecentActivity(limit = 20) {
  await connect();
  const result = await db.query(`
    (SELECT 'email_sent' as type, business_name as title, to_email as detail, sent_at as date FROM emails_log WHERE status = 'sent' ORDER BY sent_at DESC LIMIT $1)
    UNION ALL
    (SELECT 'response' as type, business_name as title, email as detail, updated_at as date FROM conversations WHERE status != 'active' ORDER BY updated_at DESC LIMIT $1)
    ORDER BY date DESC LIMIT $1
  `, [limit]);
  return result.rows;
}

async function getBusinessesPaginated(page = 1, perPage = 25, filters = {}) {
  await connect();
  const offset = (page - 1) * perPage;
  let where = [];
  let values = [];
  let i = 1;

  if (filters.search) { where.push(`(name ILIKE $${i} OR city ILIKE $${i} OR email ILIKE $${i})`); values.push(`%${filters.search}%`); i++; }
  if (filters.country) { where.push(`country = $${i++}`); values.push(filters.country); }
  if (filters.profession) { where.push(`profession_id = $${i++}`); values.push(filters.profession); }
  if (filters.status === 'no-website') { where.push(`has_website = FALSE`); }
  if (filters.status === 'waiting') { where.push(`has_website = FALSE AND email IS NOT NULL AND email_sent = FALSE`); }
  if (filters.status === 'sent') { where.push(`email_sent = TRUE`); }
  if (filters.status === 'responded') { where.push(`responded = TRUE`); }
  if (filters.status === 'interested') { where.push(`interested = TRUE`); }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const countResult = await db.query(`SELECT COUNT(*) as total FROM businesses ${whereClause}`, values);
  const total = parseInt(countResult.rows[0].total);

  values.push(perPage, offset);
  const result = await db.query(
    `SELECT * FROM businesses ${whereClause} ORDER BY created_at DESC LIMIT $${i++} OFFSET $${i}`,
    values
  );

  return {
    businesses: result.rows,
    total,
    page,
    perPage,
    totalPages: Math.ceil(total / perPage)
  };
}

module.exports = {
  db,
  connect,
  initTables,
  addBusiness,
  updateBusiness,
  getBusinesses,
  getBusinessByUid,
  getBusinessesWithoutWebsite,
  isAlreadyContacted,
  logEmail,
  getTodayEmailCount,
  getEmailsLog,
  addConversation,
  getConversations,
  findConversationByEmail,
  updateConversation,
  getConversationMessages,
  getStats,
  saveStatsSnapshot,
  searchBusinesses,
  getRecentActivity,
  getBusinessesPaginated
};
