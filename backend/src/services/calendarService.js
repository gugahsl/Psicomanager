const { google } = require('googleapis');
const db = require('../config/database');

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const SCOPES = ['https://www.googleapis.com/auth/calendar.events'];

function getAuthUrl() {
  return oauth2Client.generateAuthUrl({
    access_type: 'offline', // Necessario para pegar refresh_token
    scope: SCOPES,
    prompt: 'consent'       // Forca pedir concentimento para sempre vir o refresh_token
  });
}

async function handleCallback(code, userId) {
  try {
    const { tokens } = await oauth2Client.getToken(code);
    if (tokens.refresh_token) {
      await db.query(
        'UPDATE users SET google_refresh_token = $1 WHERE id = $2',
        [tokens.refresh_token, userId]
      );
      return true;
    }
    // Se nao veio refresh_token, pode ser que o usuario ja tenha autorizado antes sem o prompt: 'consent'
    return false;
  } catch (err) {
    console.error('Erro ao pegar tokens do Google:', err);
    throw err;
  }
}

async function getClientForUser(userId) {
  // Primeiro tenta o proprio usuario
  let result = await db.query('SELECT google_refresh_token FROM users WHERE id = $1', [userId]);
  
  // Se o usuario nao tem token, usa qualquer usuario que tenha (ex: admin)
  if (result.rowCount === 0 || !result.rows[0].google_refresh_token) {
    result = await db.query('SELECT id, google_refresh_token FROM users WHERE google_refresh_token IS NOT NULL LIMIT 1');
    if (result.rowCount === 0) {
      console.log('[Calendar] Nenhum usuario tem Google Calendar vinculado.');
      return null;
    }
    console.log('[Calendar] Usando token do usuario substituto para sincronizacao.');
  }

  const client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
  
  client.setCredentials({ refresh_token: result.rows[0].google_refresh_token });
  return google.calendar({ version: 'v3', auth: client });
}

async function insertEvent(userId, appointmentId, patientName, dateTime, durationMinutes) {
  console.log(`[Calendar] insertEvent chamado - userId: ${userId}, paciente: ${patientName}`);
  const calendar = await getClientForUser(userId);
  if (!calendar) {
    console.log('[Calendar] Nenhum cliente Google disponivel, pulando sincronizacao.');
    return null;
  }

  const start = new Date(dateTime);
  const end = new Date(start.getTime() + durationMinutes * 60000);

  const event = {
    summary: `Sessão PsicoManager: ${patientName}`,
    description: 'Sessão agendada pelo sistema PsicoManager.',
    start: { dateTime: start.toISOString(), timeZone: 'America/Sao_Paulo' },
    end: { dateTime: end.toISOString(), timeZone: 'America/Sao_Paulo' },
    reminders: { useDefault: true }
  };

  try {
    console.log('[Calendar] Enviando evento para o Google...');
    const res = await calendar.events.insert({
      calendarId: 'primary',
      resource: event,
    });
    
    const googleEventId = res.data.id;
    console.log('[Calendar] Evento criado com sucesso! ID:', googleEventId);
    await db.query('UPDATE appointments SET google_event_id = $1 WHERE id = $2', [googleEventId, appointmentId]);
    return googleEventId;
  } catch (err) {
    console.error('[Calendar] ERRO ao inserir no Google Calendar:', err.message);
    console.error('[Calendar] Detalhes:', err.response?.data || err);
    return null;
  }
}

async function updateEvent(userId, googleEventId, patientName, dateTime, durationMinutes) {
  if (!googleEventId) return;
  const calendar = await getClientForUser(userId);
  if (!calendar) return;

  const start = new Date(dateTime);
  const end = new Date(start.getTime() + durationMinutes * 60000);

  const event = {
    summary: `Sessão PsicoManager: ${patientName}`,
    description: 'Sessão reagendada/atualizada pelo sistema PsicoManager.',
    start: { dateTime: start.toISOString(), timeZone: 'America/Sao_Paulo' },
    end: { dateTime: end.toISOString(), timeZone: 'America/Sao_Paulo' }
  };

  try {
    await calendar.events.update({
      calendarId: 'primary',
      eventId: googleEventId,
      resource: event,
    });
  } catch (err) {
    console.error('Erro ao atualizar no Google Calendar:', err.message);
  }
}

async function deleteEvent(userId, googleEventId) {
  if (!googleEventId) return;
  const calendar = await getClientForUser(userId);
  if (!calendar) return;

  try {
    await calendar.events.delete({
      calendarId: 'primary',
      eventId: googleEventId,
    });
  } catch (err) {
    console.error('Erro ao deletar no Google Calendar:', err.message);
  }
}

module.exports = {
  getAuthUrl,
  handleCallback,
  insertEvent,
  updateEvent,
  deleteEvent
};
