// reminderRoutes.js - Rotas de gestao e disparo de lembretes D-1
const router = require('express').Router();
const { query } = require('../config/database');
const auth = require('../middlewares/authMiddleware');
const { sendEmail } = require('../services/emailService');

router.use(auth);

// GET /api/reminders - Listar todos os agendamentos com status de lembrete
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT a.id as appointment_id, a.date_time,
             p.id as patient_id,
             p.name as patient_name, p.email as patient_email, p.phone as patient_phone,
             u.name as psychologist_name,
             r.id as reminder_id,
             COALESCE(r.type, 'EMAIL') as type,
             COALESCE(r.status, 'PENDING') as status,
             r.sent_at,
             r.message
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN users u ON a.psychologist_id = u.id
      LEFT JOIN reminders r ON r.appointment_id = a.id
      WHERE a.status IN ('CONFIRMED', 'PENDING')
        AND a.date_time >= NOW() - INTERVAL '12 hours'
        AND a.patient_id != '00000000-0000-0000-0021-999999999999' -- Exclui bloqueios de horario
      ORDER BY a.date_time ASC
    `);

    const data = result.rows.map(row => {
      const dt = new Date(row.date_time);
      const timeStr = dt.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
      const dateStr = dt.toLocaleDateString('pt-BR');
      const defaultMsg = `Lembrete da sua consulta com ${row.psychologist_name} no dia ${dateStr} às ${timeStr}.`;

      return {
        id: row.reminder_id ? row.reminder_id : 'appt_' + row.appointment_id,
        appointment_id: row.appointment_id,
        patient_id: row.patient_id,
        patient_name: row.patient_name,
        patient_email: row.patient_email,
        patient_phone: row.patient_phone,
        psychologist_name: row.psychologist_name,
        date_time: row.date_time,
        type: row.type,
        status: row.status,
        sent_at: row.sent_at,
        message: row.message || defaultMsg
      };
    });

    return res.json({ success: true, data });
  } catch (err) {
    console.error('[Reminders] List error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao buscar agendamentos para lembretes.' });
  }
});

// POST /api/reminders/trigger-cron - Dispara a rotina D-1
router.post('/trigger-cron', async (req, res) => {
  try {
    const tomorrowStart = new Date();
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    tomorrowStart.setHours(0, 0, 0, 0);

    const tomorrowEnd = new Date(tomorrowStart);
    tomorrowEnd.setHours(23, 59, 59, 999);

    const appointmentsRes = await query(`
      SELECT a.id, a.date_time, p.id as patient_id, p.name as patient_name, p.email as patient_email, u.name as psychologist_name
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN users u ON a.psychologist_id = u.id
      WHERE a.status = 'CONFIRMED'
        AND a.date_time BETWEEN $1 AND $2
        AND a.patient_id != '00000000-0000-0000-0021-999999999999'
    `, [tomorrowStart.toISOString(), tomorrowEnd.toISOString()]);

    let createdCount = 0;
    let sentCount = 0;

    for (const appt of appointmentsRes.rows) {
      const existsRes = await query('SELECT id FROM reminders WHERE appointment_id = $1', [appt.id]);
      let reminderId;
      const dt = new Date(appt.date_time);
      const timeStr = dt.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
      const dateStr = dt.toLocaleDateString('pt-BR');
      const msgText = `Lembrete da sua consulta com ${appt.psychologist_name} no dia ${dateStr} às ${timeStr}.`;

      if (existsRes.rows.length === 0) {
        const insertRes = await query(`
          INSERT INTO reminders (appointment_id, type, status, message)
          VALUES ($1, 'EMAIL', 'PENDING', $2)
          RETURNING id
        `, [appt.id, msgText]);
        reminderId = insertRes.rows[0].id;
        createdCount++;
      } else {
        reminderId = existsRes.rows[0].id;
      }

      const remState = await query('SELECT status FROM reminders WHERE id = $1', [reminderId]);
      if (remState.rows[0]?.status === 'PENDING') {
        const success = await sendReminderEmail(reminderId, appt);
        if (success) sentCount++;
      }
    }

    return res.json({
      success: true,
      data: {
        message: `Cron executado. ${createdCount} novos lembretes gerados. ${sentCount} e-mails enviados.`,
        created: createdCount,
        sent: sentCount
      }
    });
  } catch (err) {
    console.error('[Reminders] Trigger cron error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao disparar rotina de lembretes.' });
  }
});

// POST /api/reminders/:id/send - Enviar individualmente agora (ou reenviar)
router.post('/:id/send', async (req, res) => {
  try {
    const { id } = req.params;
    let appointmentId = id;
    let reminderId = null;

    if (id.startsWith('appt_')) {
      appointmentId = id.replace('appt_', '');
    }

    // Busca ou cria o registro de lembrete
    let reminderRes;
    if (appointmentId !== id) {
      reminderRes = await query('SELECT * FROM reminders WHERE appointment_id = $1', [appointmentId]);
    } else {
      reminderRes = await query('SELECT * FROM reminders WHERE id = $1', [id]);
    }

    let reminder;
    if (reminderRes.rows.length === 0) {
      const apptRes = await query(`
        SELECT a.id, a.date_time, p.name as patient_name, u.name as psychologist_name
        FROM appointments a
        JOIN patients p ON a.patient_id = p.id
        JOIN users u ON a.psychologist_id = u.id
        WHERE a.id = $1
      `, [appointmentId]);

      if (apptRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Agendamento associado não encontrado.' });
      }

      const apptInfo = apptRes.rows[0];
      const dt = new Date(apptInfo.date_time);
      const timeStr = dt.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
      const dateStr = dt.toLocaleDateString('pt-BR');
      const defaultMsg = `Lembrete da sua consulta com ${apptInfo.psychologist_name} no dia ${dateStr} às ${timeStr}.`;

      const insertRes = await query(`
        INSERT INTO reminders (appointment_id, type, status, message)
        VALUES ($1, 'EMAIL', 'PENDING', $2)
        RETURNING *
      `, [appointmentId, defaultMsg]);
      reminder = insertRes.rows[0];
    } else {
      reminder = reminderRes.rows[0];
    }

    // Busca os dados completos para enviar o e-mail
    const fullDataRes = await query(`
      SELECT r.id, r.message, a.date_time, p.name as patient_name, p.email as patient_email, u.name as psychologist_name
      FROM reminders r
      JOIN appointments a ON r.appointment_id = a.id
      JOIN patients p ON a.patient_id = p.id
      JOIN users u ON a.psychologist_id = u.id
      WHERE r.id = $1
    `, [reminder.id]);

    const item = fullDataRes.rows[0];
    const success = await sendReminderEmail(reminder.id, {
      id: reminder.appointment_id,
      date_time: item.date_time,
      patient_name: item.patient_name,
      patient_email: item.patient_email,
      psychologist_name: item.psychologist_name
    });

    if (success) {
      return res.json({ success: true, message: 'Lembrete enviado com sucesso.' });
    } else {
      return res.status(400).json({ success: false, error: 'Não foi possível enviar o e-mail (paciente sem e-mail ou falha no servidor).' });
    }
  } catch (err) {
    console.error('[Reminders] Manual send error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao enviar lembrete: ' + err.message });
  }
});

// DELETE /api/reminders/:id - Excluir lembrete da fila
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (id.startsWith('appt_')) {
      return res.json({ success: true });
    }
    const result = await query('DELETE FROM reminders WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Lembrete não encontrado.' });
    }
    return res.json({ success: true });
  } catch (err) {
    console.error('[Reminders] Delete error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao excluir lembrete.' });
  }
});

/**
 * Função interna para formatar e disparar e-mail de lembrete.
 */
async function sendReminderEmail(reminderId, appt) {
  if (!appt.patient_email) {
    await query("UPDATE reminders SET status = 'FAILED' WHERE id = $1", [reminderId]);
    return false;
  }

  const dt = new Date(appt.date_time);
  const dateFormatted = dt.toLocaleDateString('pt-BR');
  const timeFormatted = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const html = `
    <div style="font-family: 'Outfit', sans-serif, Arial; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid rgba(139,92,246,0.15); border-radius: 16px; background-color: #0f172a; color: #f1f5f9;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #a78bfa; margin: 0; font-size: 1.5rem; font-weight: 700; letter-spacing: -0.025em;">PsicoManager</h2>
        <p style="color: #94a3b8; font-size: 0.85rem; margin: 4px 0 0 0;">Lembrete de Sessão Agendada</p>
      </div>
      
      <p style="font-size: 0.95rem; line-height: 1.6; color: #cbd5e1;">
        Olá, <strong>${appt.patient_name}</strong>!
      </p>
      <p style="font-size: 0.95rem; line-height: 1.6; color: #cbd5e1; margin-bottom: 20px;">
        Gostaríamos de lembrar que sua consulta de psicologia está agendada para amanhã:
      </p>
      
      <div style="background-color: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05); border-radius: 12px; padding: 18px; margin-bottom: 24px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 0.92rem;">
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-weight: 500; width: 120px;">Profissional:</td>
            <td style="padding: 6px 0; color: #e2e8f0; font-weight: 600;">${appt.psychologist_name}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-weight: 500;">Data:</td>
            <td style="padding: 6px 0; color: #e2e8f0; font-weight: 600;">${dateFormatted}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-weight: 500;">Horário:</td>
            <td style="padding: 6px 0; color: #a78bfa; font-weight: 700;">${timeFormatted}</td>
          </tr>
        </table>
      </div>
      
      <p style="font-size: 0.85rem; line-height: 1.5; color: #64748b; margin-top: 24px; font-style: italic;">
        Aviso: Caso precise reagendar ou cancelar, por favor entre em contato com pelo menos 24 horas de antecedência.
      </p>
      
      <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.08); margin: 24px 0;" />
      
      <div style="text-align: center;">
        <p style="font-size: 0.78rem; color: #475569; margin: 0;">Este é um e-mail automático enviado pela plataforma PsicoManager.</p>
      </div>
    </div>
  `;

  try {
    await sendEmail({
      to: appt.patient_email,
      subject: `Lembrete de Consulta — ${appt.psychologist_name}`,
      html
    });

    await query("UPDATE reminders SET status = 'SENT', sent_at = NOW() WHERE id = $1", [reminderId]);
    return true;
  } catch (err) {
    console.error(`[Reminders] Failed to send email for reminder ID ${reminderId}:`, err.message);
    await query("UPDATE reminders SET status = 'FAILED' WHERE id = $1", [reminderId]);
    return false;
  }
}

module.exports = router;
