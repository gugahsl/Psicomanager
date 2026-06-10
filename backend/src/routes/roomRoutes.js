const router = require('express').Router();
const { query, cacheGet, cacheSet, cacheClear } = require('../config/database');
const auth = require('../middlewares/authMiddleware');

router.use(auth);

// GET /api/rooms
router.get('/', async (req, res) => {
  try {
    const cached = cacheGet('rooms');
    if (cached) return res.json({ success: true, data: cached });
    const result = await query('SELECT * FROM rooms WHERE active = true ORDER BY name ASC');
    cacheSet('rooms', result.rows, 120000); // cache 2 minutos
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao buscar salas: ' + err.message });
  }
});

// POST /api/rooms
router.post('/', async (req, res) => {
  try {
    const { name, description, color, capacity } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'Nome é obrigatório.' });
    const result = await query(
      `INSERT INTO rooms (name, description, color, capacity) VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, description, color || '#8b5cf6', capacity || 1]
    );
    cacheClear('rooms'); // invalida cache
    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao criar sala: ' + err.message });
  }
});

// DELETE /api/rooms/:id
router.delete('/:id', async (req, res) => {
  try {
    await query('UPDATE rooms SET active = false WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao remover sala: ' + err.message });
  }
});

module.exports = router;
