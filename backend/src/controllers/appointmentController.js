// appointmentController.js - Controlador HTTP do modulo de Agenda
const service = require('../services/appointmentService');

const ok  = (res, data, code = 200) => res.status(code).json({ success: true,  data });
const err = (res, msg, code = 400)  => res.status(code).json({ success: false, error: msg });

class AppointmentController {
  async create(req, res) {
    try {
      const appt = await service.create(req.body);
      ok(res, appt, 201);
    } catch (e) { err(res, e.message); }
  }

  async getById(req, res) {
    try {
      const appt = await service.getById(req.params.id);
      ok(res, appt);
    } catch (e) { err(res, e.message, 404); }
  }

  async update(req, res) {
    try {
      const appt = await service.update(req.params.id, req.body);
      ok(res, appt);
    } catch (e) { err(res, e.message); }
  }

  async delete(req, res) {
    try {
      await service.delete(req.params.id);
      ok(res, { message: 'Agendamento removido com sucesso.' });
    } catch (e) { err(res, e.message); }
  }
}

module.exports = new AppointmentController();
