// src/emailer.js - Slanje i primanje mejlova (OAuth2 verzija)
const nodemailer = require('nodemailer');
const { google } = require('googleapis');
const { generateFirstEmail, generateReply, analyzeReply } = require('./ai-engine');
const db = require('./database');

require('dotenv').config();

// ============================================
// Gmail OAuth2 Setup
// ============================================
function createOAuth2Client() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    'https://developers.google.com/oauthplayground'
  );

  oauth2Client.setCredentials({
    refresh_token: process.env.GMAIL_REFRESH_TOKEN
  });

  return oauth2Client;
}

async function createTransporter() {
  const oauth2Client = createOAuth2Client();
  const { token } = await oauth2Client.getAccessToken();

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      type: 'OAuth2',
      user: process.env.GMAIL_USER,
      clientId: process.env.GMAIL_CLIENT_ID,
      clientSecret: process.env.GMAIL_CLIENT_SECRET,
      refreshToken: process.env.GMAIL_REFRESH_TOKEN,
      accessToken: token
    }
  });

  await transporter.verify();
  console.log('   ✅ Gmail OAuth2 konekcija uspješna');
  return transporter;
}

function createGmailAPI() {
  const oauth2Client = createOAuth2Client();
  return google.gmail({ version: 'v1', auth: oauth2Client });
}

// ============================================
// Pošalji personalizovani mejl biznisu
// ============================================
async function sendOutreachEmail(business) {
  const todayCount = await db.getTodayEmailCount();
  const limit = parseInt(process.env.DAILY_EMAIL_LIMIT || '30');

  if (todayCount >= limit) {
    console.log(`⚠️  Dostignut dnevni limit od ${limit} mejlova.`);
    return { sent: false, reason: 'daily_limit' };
  }

  if (!business.email) {
    console.log(`⚠️  ${business.name} nema email adresu.`);
    return { sent: false, reason: 'no_email' };
  }

  if (business.emailSent) {
    console.log(`⚠️  ${business.name} je već kontaktiran.`);
    return { sent: false, reason: 'already_sent' };
  }

  try {
    console.log(`🤖 Generišem mejl za ${business.name} (${business.profession}, ${business.city})...`);
    const { subject, body } = await generateFirstEmail(business);

    console.log(`📧 Šaljem mejl na ${business.email}...`);
    console.log(`   Subject: ${subject}`);

    const transporter = await createTransporter();

    const mailOptions = {
      from: `"${process.env.COMPANY_NAME || 'Webkutak'}" <${process.env.GMAIL_USER}>`,
      to: business.email,
      subject: subject,
      text: body,
      html: formatEmailHTML(body),
      headers: {
        'X-Webkutak-BusinessId': business.uid,
        'X-Webkutak-Campaign': 'outreach-v1'
      }
    };

    const info = await transporter.sendMail(mailOptions);

    await db.updateBusiness(business.uid, {
      emailSent: true,
      emailSentAt: new Date().toISOString(),
      emailSubject: subject
    });

    await db.logEmail({
      businessId: business.uid,
      businessName: business.name,
      to: business.email,
      subject,
      body,
      messageId: info.messageId,
      status: 'sent'
    });

    await db.addConversation({
      businessId: business.uid,
      businessName: business.name,
      email: business.email,
      profession: business.profession,
      city: business.city,
      country: business.country,
      messages: [{
        from: 'us',
        subject,
        text: body,
        date: new Date().toISOString()
      }]
    });

    console.log(`✅ Mejl poslat: ${business.name} (${business.email})`);
    return { sent: true, messageId: info.messageId };

  } catch (error) {
    console.error(`❌ Greška pri slanju mejla za ${business.name}:`, error.message);

    await db.logEmail({
      businessId: business.uid,
      businessName: business.name,
      to: business.email,
      subject: 'FAILED',
      body: '',
      status: 'failed',
      error: error.message
    });

    return { sent: false, reason: 'error', error: error.message };
  }
}

// ============================================
// Pošalji batch mejlova
// ============================================
async function sendBatchEmails(limit = null) {
  const businesses = await db.getBusinessesWithoutWebsite();
  const maxToSend = limit || parseInt(process.env.DAILY_EMAIL_LIMIT || '30');
  const delay = parseInt(process.env.DELAY_BETWEEN_EMAILS_MS || '60000');

  console.log(`\n📬 Šaljem mejlove: ${Math.min(businesses.length, maxToSend)} biznisa čeka`);

  let sent = 0;
  let failed = 0;

  for (const biz of businesses.slice(0, maxToSend)) {
    const result = await sendOutreachEmail(biz);

    if (result.sent) sent++;
    else if (result.reason === 'daily_limit') {
      return { sent, failed, limitReached: true };
    }
    else failed++;

    if (sent < maxToSend) {
      console.log(`   ⏳ Čekam ${delay / 1000}s...`);
      await sleep(delay);
    }
  }

  console.log(`\n📊 Rezultat: ${sent} poslato, ${failed} neuspjelo`);
  return { sent, failed, limitReached: false };
}

// ============================================
// Provjeri inbox za odgovore (Gmail API)
// ============================================
async function checkForReplies() {
  console.log('\n📥 Provjeravam inbox za odgovore...');

  try {
    const gmail = createGmailAPI();
    const sevenDaysAgo = Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000);

    const res = await gmail.users.messages.list({
      userId: 'me',
      q: `is:unread after:${sevenDaysAgo}`,
      maxResults: 50
    });

    const messages = res.data.messages || [];
    console.log(`   Pronađeno ${messages.length} nepročitanih mejlova`);

    let repliesProcessed = 0;

    for (const msg of messages) {
      try {
        const fullMsg = await gmail.users.messages.get({
          userId: 'me',
          id: msg.id,
          format: 'full'
        });

        const headers = fullMsg.data.payload.headers;
        const fromHeader = headers.find(h => h.name.toLowerCase() === 'from');
        const subjectHeader = headers.find(h => h.name.toLowerCase() === 'subject');

        if (!fromHeader) continue;

        const fromMatch = fromHeader.value.match(/<(.+?)>/) || [null, fromHeader.value];
        const fromEmail = (fromMatch[1] || fromHeader.value).trim().toLowerCase();
        const subject = subjectHeader?.value || '';

        const conversation = await db.findConversationByEmail(fromEmail);

        if (conversation) {
          console.log(`   📩 Odgovor od: ${conversation.businessName} (${fromEmail})`);

          const textBody = extractEmailBody(fullMsg.data.payload);
          const business = await db.getBusinessByUid(conversation.business_uid);
          const analysis = await analyzeReply(business, textBody);

          console.log(`   📊 Sentiment: ${analysis.sentiment}, Zainteresovan: ${analysis.interested}`);
          console.log(`   📝 Rezime: ${analysis.summary}`);

          const convMessages = conversation.messages || [];
          convMessages.push({
            from: 'client',
            text: textBody,
            subject,
            date: new Date().toISOString(),
            analysis
          });

          await db.updateConversation(conversation.id, { messages: convMessages });
          await db.updateBusiness(conversation.businessId, {
            responded: true,
            respondedAt: new Date().toISOString(),
            interested: analysis.interested
          });

          if (analysis.sentiment !== 'negative' || analysis.interested !== false) {
            const reply = await generateReply(business, convMessages, textBody);
            const transporter = await createTransporter();
            const messageId = headers.find(h => h.name.toLowerCase() === 'message-id')?.value;

            await transporter.sendMail({
              from: `"${process.env.COMPANY_NAME || 'Webkutak'}" <${process.env.GMAIL_USER}>`,
              to: fromEmail,
              subject: subject.startsWith('Re:') ? subject : `Re: ${subject}`,
              text: reply.body,
              html: formatEmailHTML(reply.body),
              inReplyTo: messageId,
              references: messageId
            });

            convMessages.push({
              from: 'us',
              text: reply.body,
              date: new Date().toISOString()
            });

            await db.updateConversation(conversation.id, {
              messages: convMessages,
              status: analysis.interested === true ? 'converted' : 'active'
            });

            console.log(`   ✅ Automatski odgovor poslat`);
          } else {
            console.log(`   ℹ️  Klijent nije zainteresovan`);
            await db.updateConversation(conversation.id, { status: 'closed' });
          }

          await gmail.users.messages.modify({
            userId: 'me',
            id: msg.id,
            requestBody: { removeLabelIds: ['UNREAD'] }
          });

          repliesProcessed++;
        }
      } catch (err) {
        console.error(`   ❌ Greška pri obradi mejla:`, err.message);
      }
    }

    console.log(`   ✅ Obrađeno ${repliesProcessed} odgovora`);
    return repliesProcessed;

  } catch (error) {
    console.error('❌ Gmail API greška:', error.message);
    if (error.message.includes('invalid_grant') || error.message.includes('Token')) {
      console.error('\n⚠️  Refresh token je istekao!');
      console.error('Ponovo generiši na: https://developers.google.com/oauthplayground');
    }
    return 0;
  }
}

// ============================================
// Izvuci tekst iz Gmail payload-a
// ============================================
function extractEmailBody(payload) {
  let body = '';

  if (payload.body && payload.body.data) {
    body = Buffer.from(payload.body.data, 'base64').toString('utf8');
  }

  if (!body && payload.parts) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body && part.body.data) {
        body = Buffer.from(part.body.data, 'base64').toString('utf8');
        break;
      }
    }
    if (!body) {
      for (const part of payload.parts) {
        if (part.mimeType === 'text/html' && part.body && part.body.data) {
          const html = Buffer.from(part.body.data, 'base64').toString('utf8');
          body = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
          break;
        }
        if (part.parts) {
          body = extractEmailBody(part);
          if (body) break;
        }
      }
    }
  }

  return body || '(prazan mejl)';
}

function formatEmailHTML(text) {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const htmlBody = escaped
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>');

  return `
    <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333; line-height: 1.6;">
      <p>${htmlBody}</p>
    </div>
  `;
}

async function testConnection() {
  console.log('🔌 Testiram Gmail OAuth2 konekciju...\n');

  try {
    console.log('1. Testiram slanje (SMTP OAuth2)...');
    const transporter = await createTransporter();
    console.log('');

    console.log('2. Testiram čitanje (Gmail API)...');
    const gmail = createGmailAPI();
    const profile = await gmail.users.getProfile({ userId: 'me' });
    console.log(`   ✅ Gmail API OK - Nalog: ${profile.data.emailAddress}\n`);

    console.log('✅ SVE KONEKCIJE USPJEŠNE!');
    return true;
  } catch (error) {
    console.error('❌ Greška:', error.message);
    if (error.message.includes('invalid_client')) {
      console.error('\n💡 Client ID ili Client Secret su pogrešni.');
    } else if (error.message.includes('invalid_grant')) {
      console.error('\n💡 Refresh Token je nevažeći. Ponovo generiši.');
    }
    return false;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = {
  sendOutreachEmail,
  sendBatchEmails,
  checkForReplies,
  testConnection,
  createTransporter
};
