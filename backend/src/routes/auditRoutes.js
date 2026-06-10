// auditRoutes.js - Rotas de busca e registro de logs de auditoria
const router = require('express').Router();
const { query } = require('../config/database');
const auth = require('../middlewares/authMiddleware');
const role = require('../middlewares/roleMiddleware');
const { logAudit } = require('../services/auditService');

// GET /api/audit-logs - Listar logs de auditoria (Apenas ADMIN)
router.get('/', auth, role('ADMIN'), async (req, res) => {
  try {
    const result = await query(`
      SELECT al.id, al.user_id, al.action, al.details, al.ip_address, al.created_at,
             COALESCE(u.name, 'Sistema') as user_name
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ORDER BY al.created_at DESC
      LIMIT 100
    `);
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('[AuditLogs] Fetch error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao buscar logs de auditoria.' });
  }
});

// POST /api/audit-logs - Registrar log vindo do frontend (Qualquer usuario autenticado)
router.post('/', auth, async (req, res) => {
  try {
    const { action, details } = req.body;
    if (!action || !details) {
      return res.status(400).json({ success: false, error: 'Acao e detalhes sao obrigatorios.' });
    }
    await logAudit(req.user.id, action, details, req);
    return res.json({ success: true });
  } catch (err) {
    console.error('[AuditLogs] Insert error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao salvar log de auditoria.' });
  }
});

module.exports = router;
