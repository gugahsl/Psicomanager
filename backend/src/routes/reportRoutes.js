// reportRoutes.js
const router = require('express').Router();
const ctrl   = require('../controllers/reportController');
const auth   = require('../middlewares/authMiddleware');
const role   = require('../middlewares/roleMiddleware');

// GET /api/reports/dashboard - Dashboard de relatorios (ADMIN e PSYCHOLOGIST)
router.get('/dashboard', auth, role('ADMIN', 'PSYCHOLOGIST'), ctrl.getDashboard);

// GET /api/reports/pending-evolutions - Consultas passadas sem prontuario preenchido
router.get('/pending-evolutions', auth, role('ADMIN', 'PSYCHOLOGIST'), ctrl.getPendingEvolutions);

// GET /api/reports/export-excel - Exportacao geral para planilha Excel (Apenas ADMIN)
router.get('/export-excel', auth, role('ADMIN'), ctrl.exportExcel);

module.exports = router;
