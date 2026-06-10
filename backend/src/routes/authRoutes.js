// authRoutes.js - Rotas de autenticacao
const router = require('express').Router();
const { query } = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const { logAudit } = require('../services/auditService');

const JWT_SECRET = process.env.JWT_SECRET || 'psicomanager_jwt_secreto_2024';

// Verifica se o banco esta configurado
function checkDbConfigured(res) {
  const url = process.env.DATABASE_URL || '';
  if (!url || url.includes('SUA_SENHA') || url.includes('SEU_PROJECT') || url.includes('[')) {
    res.status(503).json({
      success: false,
      error: 'Banco de dados não configurado. Edite o arquivo backend/.env e informe sua DATABASE_URL do Supabase.'
    });
    return false;
  }
  return true;
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  // Verifica se o banco esta configurado
  if (!checkDbConfigured(res)) return;

  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'E-mail e senha sao obrigatorios.' });
    }

    const result = await query(
      'SELECT id, name, email, password_hash, role FROM users WHERE email = $1 AND active = true LIMIT 1',
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, error: 'Credenciais invalidas. Verifique e-mail e senha.' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({ success: false, error: 'Senha incorreta.' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    // Grava log de auditoria
    await logAudit(user.id, 'USER_LOGIN', `Usuário ${user.name} fez login no sistema.`, req);

    return res.json({
      success: true,
      data: {
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
      }
    });
  } catch (err) {
    console.error('[Auth] Login error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao conectar ao banco de dados: ' + err.message });
  }
});

// GET /api/auth/me - Valida token e retorna dados do usuario
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Nao autenticado.' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    return res.json({ success: true, data: { id: decoded.id, email: decoded.email, role: decoded.role, name: decoded.name } });
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Token invalido.' });
  }
});

// POST /api/auth/register - Cria usuario admin (apenas para setup inicial)
router.post('/register', async (req, res) => {
  if (!checkDbConfigured(res)) return;

  try {
    const { name, email, password, role = 'ADMIN' } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, error: 'Nome, e-mail e senha sao obrigatorios.' });
    }

    const exists = await query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (exists.rows.length > 0) {
      return res.status(400).json({ success: false, error: 'Este e-mail ja esta cadastrado.' });
    }

    const hash = await bcrypt.hash(password, 12);
    const result = await query(
      `INSERT INTO users (name, email, password_hash, role, active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, name, email, role`,
      [name, email.toLowerCase(), hash, role]
    );

    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('[Auth] Register error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao cadastrar usuario: ' + err.message });
  }
});

module.exports = router;
