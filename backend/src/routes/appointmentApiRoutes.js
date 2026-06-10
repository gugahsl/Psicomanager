// appointmentsApiRoutes.js - CRUD de agendamentos conectado ao Supabase
const router = require('express').Router();
const { query } = require('../config/database');
const auth   = require('../middlewares/authMiddleware');
const calendarService = require('../services/calendarService');

router.use(auth);

// GET /api/appointments - Listar todos os agendamentos
router.get('/', async (req, res) => {
  try {
    const result = await query(
      `SELECT a.id, a.date_time, a.duration_minutes, a.status, a.notes,
              p.id as patient_id, p.name as patient_name,
              u.id as psychologist_id, u.name as psychologist_name
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN users    u ON a.psychologist_id = u.id
       WHERE a.status != 'CANCELLED'
       ORDER BY a.date_time DESC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('[Appointments] List error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao buscar agendamentos.' });
  }
});

// POST /api/appointments - Criar agendamento
router.post('/', async (req, res) => {
  try {
    const { patientId, psychologistId, dateTime, durationMinutes = 50, status = 'PENDING', notes } = req.body;

    if (!patientId || !psychologistId || !dateTime) {
      return res.status(400).json({ success: false, error: 'Paciente, psicólogo e data/hora são obrigatórios.' });
    }

    // Verificar conflito de horário
    const start = new Date(dateTime);
    const end   = new Date(start.getTime() + durationMinutes * 60000);

    const conflict = await query(
      `SELECT id FROM appointments
       WHERE (psychologist_id = $1 OR patient_id = $2)
         AND status NOT IN ('CANCELLED')
         AND date_time < $4
         AND date_time + (duration_minutes * INTERVAL '1 minute') > $3`,
      [psychologistId, patientId, start.toISOString(), end.toISOString()]
    );

    if (conflict.rows.length > 0) {
      return res.status(400).json({ success: false, error: 'Conflito de horário: já existe uma sessão neste período.' });
    }

    const result = await query(
      `INSERT INTO appointments (patient_id, psychologist_id, date_time, duration_minutes, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, patient_id, psychologist_id, date_time, duration_minutes, status, notes, created_at`,
      [patientId, psychologistId, start.toISOString(), durationMinutes, status, notes || null]
    );

    const appt = result.rows[0];

    // Cria lembrete pendente automático se a consulta for confirmada (e não for um bloqueio de horário)
    if (appt.status === 'CONFIRMED' && appt.patient_id !== '00000000-0000-0000-0021-999999999999') {
      try {
        const psychRow = await query('SELECT name FROM users WHERE id = $1', [psychologistId]);
        const psychName = psychRow.rows[0]?.name || 'Psicólogo';
        const timeStr = new Date(appt.date_time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const msgText = `Lembrete da sua consulta com ${psychName} amanhã às ${timeStr}.`;
        await query(`
          INSERT INTO reminders (appointment_id, type, status, message)
          VALUES ($1, 'EMAIL', 'PENDING', $2)
        `, [appt.id, msgText]);
      } catch (remErr) {
        console.error('[Appointments] Erro ao criar lembrete automático:', remErr.message);
      }
    }

    // Sincronizar com Google Calendar
    try {
      const patientRow = await query('SELECT name FROM patients WHERE id = $1', [patientId]);
      const patientName = patientRow.rows[0]?.name || 'Paciente';
      await calendarService.insertEvent(psychologistId, appt.id, patientName, start, durationMinutes);
    } catch (calErr) {
      console.error('[Appointments] Erro Google Calendar:', calErr.message);
    }

    return res.status(201).json({ success: true, data: appt });
  } catch (err) {
    console.error('[Appointments] Create error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao criar agendamento: ' + err.message });
  }
});

// PUT /api/appointments/:id - Atualizar agendamento
router.put('/:id', async (req, res) => {
  try {
    const { status, notes, dateTime, durationMinutes } = req.body;

    // Busca o estado atual para pegar google_event_id
    const current = await query('SELECT * FROM appointments WHERE id=$1', [req.params.id]);
    if (current.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Agendamento não encontrado.' });
    }
    const cur = current.rows[0];

    const result = await query(
      `UPDATE appointments
       SET status=$1, notes=$2, date_time=COALESCE($3, date_time), duration_minutes=COALESCE($4, duration_minutes), updated_at=NOW()
       WHERE id=$5
       RETURNING id, patient_id, psychologist_id, date_time, duration_minutes, status, notes, google_event_id`,
      [status, notes || null, dateTime || null, durationMinutes || null, req.params.id]
    );
    const updated = result.rows[0];

    // Sincronizar com Google Calendar se horário mudou
    try {
      if (cur.google_event_id && (dateTime || durationMinutes)) {
        const patientRow = await query('SELECT name FROM patients WHERE id = $1', [cur.patient_id]);
        const patientName = patientRow.rows[0]?.name || 'Paciente';
        await calendarService.updateEvent(cur.psychologist_id, cur.google_event_id, patientName, updated.date_time, updated.duration_minutes);
      }
    } catch (calErr) {
      console.error('[Appointments] Erro Google Calendar (update):', calErr.message);
    }

    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error('[Appointments] Update error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao atualizar agendamento.' });
  }
});

// DELETE /api/appointments/:id - Soft delete (cancelar)
router.delete('/:id', async (req, res) => {
  try {
    const current = await query('SELECT * FROM appointments WHERE id=$1', [req.params.id]);
    await query("UPDATE appointments SET status='CANCELLED', updated_at=NOW() WHERE id=$1", [req.params.id]);

    // Remove do Google Calendar
    try {
      if (current.rows[0]?.google_event_id) {
        await calendarService.deleteEvent(current.rows[0].psychologist_id, current.rows[0].google_event_id);
      }
    } catch (calErr) {
      console.error('[Appointments] Erro Google Calendar (delete):', calErr.message);
    }

    return res.json({ success: true, data: { message: 'Agendamento cancelado.' } });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao cancelar agendamento.' });
  }
});

module.exports = router;
