// appointmentRepository.js - Acesso ao banco de dados para Agendamentos
const db = require('../config/database');

class AppointmentRepository {
  async findById(id) {
    const sql = `
      SELECT
        a.*,
        p.name AS patient_name,
        u_psy.name AS psychologist_name
      FROM appointments a
      JOIN patients     p   ON a.patient_id      = p.id
      JOIN users        u_psy ON a.psychologist_id = u_psy.id
      WHERE a.id = $1
    `;
    const { rows } = await db.query(sql, [id]);
    return rows[0] || null;
  }

  async create(data) {
    const sql = `
      INSERT INTO appointments (patient_id, psychologist_id, date_time, duration_minutes, status, notes)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;
    const values = [
      data.patientId,
      data.psychologistId,
      data.dateTime,
      data.durationMinutes || 50,
      data.status || 'PENDING',
      data.notes || null
    ];
    const { rows } = await db.query(sql, values);
    return rows[0];
  }

  async update(id, data) {
    const fields = [];
    const values = [];
    let i = 1;
    if (data.dateTime)             { fields.push(`date_time = $${i++}`);        values.push(data.dateTime); }
    if (data.durationMinutes)      { fields.push(`duration_minutes = $${i++}`); values.push(data.durationMinutes); }
    if (data.status)               { fields.push(`status = $${i++}`);           values.push(data.status); }
    if (data.notes !== undefined)  { fields.push(`notes = $${i++}`);            values.push(data.notes); }

    if (fields.length === 0) return this.findById(id);

    values.push(id);
    const sql = `UPDATE appointments SET ${fields.join(', ')} WHERE id = $${i} RETURNING *`;
    const { rows } = await db.query(sql, values);
    return rows[0];
  }

  async delete(id) {
    await db.query('DELETE FROM appointments WHERE id = $1', [id]);
  }

  // Busca agendamentos que se sobrepoem em horario para o psicologo ou paciente
  async findOverlapping(psychologistId, patientId, startDt, endDt, excludeId = null) {
    const sql = `
      SELECT * FROM appointments
      WHERE status != 'CANCELLED'
        AND id != COALESCE($5, '00000000-0000-0000-0000-000000000000'::uuid)
        AND (psychologist_id = $1 OR patient_id = $2)
        AND date_time < $4
        AND (date_time + (duration_minutes * INTERVAL '1 minute')) > $3
    `;
    const { rows } = await db.query(sql, [psychologistId, patientId, startDt, endDt, excludeId]);
    return rows;
  }

  // Para o dashboard: contagem de sessoes confirmadas por psicologo
  async getSessionCountByPsychologist() {
    const sql = `
      SELECT
        u.name AS psychologist_name,
        COUNT(a.id)::int AS session_count
      FROM appointments a
      JOIN users u ON a.psychologist_id = u.id
      WHERE a.status = 'CONFIRMED'
      GROUP BY u.name
      ORDER BY session_count DESC
    `;
    const { rows } = await db.query(sql, []);
    return rows;
  }
}

module.exports = new AppointmentRepository();
