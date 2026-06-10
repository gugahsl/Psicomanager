const router = require('express').Router();
const { query } = require('../config/database');
const auth = require('../middlewares/authMiddleware');
const role = require('../middlewares/roleMiddleware');

router.use(auth);

// GET /api/transactions - Apenas ADMIN
router.get('/', role('ADMIN'), async (req, res) => {
  try {
    const result = await query('SELECT * FROM transactions ORDER BY date DESC');
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao buscar transacoes: ' + err.message });
  }
});

// POST /api/transactions - Apenas ADMIN
router.post('/', role('ADMIN'), async (req, res) => {
  try {
    const { description, amount, type, paymentMethod, category, date } = req.body;
    if (!description || !amount || !type) {
      return res.status(400).json({ success: false, error: 'Campos obrigatórios faltando.' });
    }
    const result = await query(
      `INSERT INTO transactions (description, amount, type, payment_method, category, date)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [description, amount, type, paymentMethod || 'OUTRO', category || null, date || new Date().toISOString()]
    );
    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao criar transacao: ' + err.message });
  }
});

// DELETE /api/transactions/:id - Apenas ADMIN
router.delete('/:id', role('ADMIN'), async (req, res) => {
  try {
    await query('DELETE FROM transactions WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao remover transacao: ' + err.message });
  }
});

module.exports = router;
