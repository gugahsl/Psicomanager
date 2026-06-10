// appointmentService.js - Regras de negocio para agendamentos
const repo = require('../repositories/appointmentRepository');
const calendarService = require('./calendarService');

class AppointmentService {
  async create(data) {
    const { dateTime, durationMinutes = 50, psychologistId, patientId } = data;

    if (!dateTime || !psychologistId || !patientId) {
      throw new Error('Data/hora, psicologo e paciente sao obrigatorios.');
    }

    const start = new Date(dateTime);
    const end   = new Date(start.getTime() + durationMinutes * 60000);

    if (start < new Date()) {
      throw new Error('Nao e possivel agendar sessoes no passado.');
    }

    const conflicts = await repo.findOverlapping(psychologistId, patientId, start, end);
    if (conflicts.length > 0) {
      throw new Error('Conflito de horario: psicologo ou paciente ja tem sessao neste periodo.');
    }

    const appt = await repo.create({ ...data, dateTime: start, durationMinutes });
    
    // Tenta sincronizar com o Google Calendar
    try {
      // Recarrega do banco para pegar o patient_name
      const fullAppt = await repo.findById(appt.id);
      if (fullAppt) {
        await calendarService.insertEvent(
          psychologistId,
          appt.id,
          fullAppt.patient_name,
          start,
          durationMinutes
        );
      }
    } catch (err) {
      console.error('Erro ao sincronizar com Google (Create):', err.message);
    }

    return appt;
  }

  async getById(id) {
    const appt = await repo.findById(id);
    if (!appt) throw new Error('Agendamento nao encontrado.');
    return appt;
  }

  async update(id, data) {
    const current = await repo.findById(id);
    if (!current) throw new Error('Agendamento nao encontrado.');

    // Revalida conflito se houver mudanca de horario
    if (data.dateTime || data.durationMinutes) {
      const start = new Date(data.dateTime || current.date_time);
      const dur   = data.durationMinutes || current.duration_minutes;
      const end   = new Date(start.getTime() + dur * 60000);
      const conflicts = await repo.findOverlapping(
        current.psychologist_id, current.patient_id, start, end, id
      );
      if (conflicts.length > 0) {
        throw new Error('Conflito de horario: o novo horario colide com outro agendamento ativo.');
      }
    }
    const updated = await repo.update(id, data);

    // Tenta atualizar no Google
    try {
      if (current.google_event_id && (data.dateTime || data.durationMinutes)) {
        await calendarService.updateEvent(
          current.psychologist_id,
          current.google_event_id,
          current.patient_name,
          updated.date_time,
          updated.duration_minutes
        );
      }
    } catch (err) {
      console.error('Erro ao sincronizar com Google (Update):', err.message);
    }

    return updated;
  }

  async delete(id) {
    const current = await repo.findById(id);
    if (!current) throw new Error('Agendamento nao encontrado.');
    
    await repo.delete(id);

    try {
      if (current.google_event_id) {
        await calendarService.deleteEvent(current.psychologist_id, current.google_event_id);
      }
    } catch (err) {
      console.error('Erro ao sincronizar com Google (Delete):', err.message);
    }
  }
}

module.exports = new AppointmentService();
