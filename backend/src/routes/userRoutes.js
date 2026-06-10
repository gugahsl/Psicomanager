// userRoutes.js - Rotas de usuários / psicólogos
const router = require('express').Router();
const { query } = require('../config/database');
const auth = require('../middlewares/authMiddleware');

router.use(auth);

// GET /api/users/psychologists - Listar psicólogos ativos
router.get('/psychologists', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, email, role FROM users WHERE role = 'PSYCHOLOGIST' AND active = true ORDER BY name ASC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('[Users] List psychologists error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao buscar psicólogos.' });
  }
});

// GET /api/users - Listar todos os usuários (admin)
router.get('/', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, email, role, active, created_at FROM users ORDER BY name ASC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao buscar usuários.' });
  }
});

module.exports = router;
