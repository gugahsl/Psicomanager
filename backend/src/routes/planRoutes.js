const router = require('express').Router();
const { query } = require('../config/database');
const auth = require('../middlewares/authMiddleware');

router.use(auth);

// GET /api/plans
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT pp.*, p.name as patient_name 
      FROM patient_plans pp 
      JOIN patients p ON pp.patient_id = p.id 
      ORDER BY pp.created_at DESC
    `);
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao buscar planos: ' + err.message });
  }
});

// POST /api/plans
router.post('/', async (req, res) => {
  try {
    const { patientId, name, totalSessions, usedSessions, discountPercent, price, status } = req.body;
    if (!patientId || !name || price === undefined) {
      return res.status(400).json({ success: false, error: 'Campos obrigatórios faltando.' });
    }

    const result = await query(
      `INSERT INTO patient_plans (patient_id, name, total_sessions, used_sessions, discount_percent, price, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [patientId, name, totalSessions || 10, usedSessions || 0, discountPercent || 0, price, status || 'ACTIVE']
    );
    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao criar plano: ' + err.message });
  }
});

// DELETE /api/plans/:id
router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM patient_plans WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao remover plano: ' + err.message });
  }
});

module.exports = router;
