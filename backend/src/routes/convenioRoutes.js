const router = require('express').Router();
const { query } = require('../config/database');
const auth = require('../middlewares/authMiddleware');

router.use(auth);

// GET /api/convenios
router.get('/', async (req, res) => {
  try {
    const result = await query('SELECT * FROM convenios WHERE active = true ORDER BY name ASC');
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao buscar convênios: ' + err.message });
  }
});

// POST /api/convenios
router.post('/', async (req, res) => {
  try {
    const { name, copayPercent, reimbursementRate, rules } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'Nome é obrigatório.' });

    const result = await query(
      `INSERT INTO convenios (name, copay_percent, reimbursement_rate, rules) VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, copayPercent || 0, reimbursementRate || 0, rules || null]
    );
    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao criar convênio: ' + err.message });
  }
});

// DELETE /api/convenios/:id
router.delete('/:id', async (req, res) => {
  try {
    await query('UPDATE convenios SET active = false WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao remover convênio: ' + err.message });
  }
});

module.exports = router;
