const router = require('express').Router();
const { query } = require('../config/database');
const auth = require('../middlewares/authMiddleware');
const role = require('../middlewares/roleMiddleware');

router.use(auth);

// GET /api/documents - Apenas PSYCHOLOGIST e ADMIN
router.get('/', role('PSYCHOLOGIST', 'ADMIN'), async (req, res) => {
  try {
    const result = await query(`
      SELECT d.*, p.name as patient_name 
      FROM documents d 
      LEFT JOIN patients p ON d.patient_id = p.id 
      ORDER BY d.created_at DESC
    `);
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao buscar documentos: ' + err.message });
  }
});

// POST /api/documents - Apenas PSYCHOLOGIST e ADMIN
router.post('/', role('PSYCHOLOGIST', 'ADMIN'), async (req, res) => {
  try {
    const { patientId, type, title, content, isTemplate } = req.body;
    if (!title || !content) {
      return res.status(400).json({ success: false, error: 'Título e conteúdo são obrigatórios.' });
    }

    const result = await query(
      `INSERT INTO documents (patient_id, created_by, type, title, content, is_template) 
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [patientId || null, req.user.id, type || 'REPORT', title, content, isTemplate || false]
    );
    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao criar documento: ' + err.message });
  }
});

// DELETE /api/documents/:id - Apenas PSYCHOLOGIST e ADMIN
router.delete('/:id', role('PSYCHOLOGIST', 'ADMIN'), async (req, res) => {
  try {
    await query('DELETE FROM documents WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao remover documento: ' + err.message });
  }
});

module.exports = router;
