// appointmentRoutes.js
const router = require('express').Router();
const ctrl   = require('../controllers/appointmentController');
const auth   = require('../middlewares/authMiddleware');
const role   = require('../middlewares/roleMiddleware');

router.use(auth);

// POST   /api/appointments        - Criar agendamento
router.post('/',    role('ADMIN','PSYCHOLOGIST','PATIENT'), ctrl.create);
// GET    /api/appointments/:id    - Buscar agendamento
router.get('/:id',  role('ADMIN','PSYCHOLOGIST','PATIENT'), ctrl.getById);
// PUT    /api/appointments/:id    - Atualizar agendamento
router.put('/:id',  role('ADMIN','PSYCHOLOGIST'),           ctrl.update);
// DELETE /api/appointments/:id    - Remover agendamento
router.delete('/:id', role('ADMIN','PSYCHOLOGIST'),         ctrl.delete);

module.exports = router;
