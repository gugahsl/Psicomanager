// database.js - Conexao com PostgreSQL/Neon usando pool de conexoes otimizado
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 10,                    // maximo de conexoes simultaneas
  min: 2,                     // manter pelo menos 2 conexoes ativas (evita cold start)
  idleTimeoutMillis: 60000,   // manter conexao ociosa por 60s
  connectionTimeoutMillis: 10000,
  keepAlive: true             // keepalive no socket TCP
});

pool.on('connect', () => {
  // Sem log a cada conexao para nao poluir o terminal
});

pool.on('error', (err) => {
  console.error('[Database] Erro inesperado no pool:', err.message);
});

// Ping a cada 4 minutos para evitar cold start do Neon.tech (que dorme apos 5min)
setInterval(async () => {
  try {
    await pool.query('SELECT 1');
  } catch (e) {
    // silencioso
  }
}, 4 * 60 * 1000);

// -------------------------------------------------------
// CACHE SIMPLES EM MEMORIA (TTL por rota)
// -------------------------------------------------------
const _cache = new Map();

function cacheGet(key) {
  const entry = _cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) { _cache.delete(key); return null; }
  return entry.data;
}

function cacheSet(key, data, ttlMs = 30000) {
  _cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function cacheClear(keyPrefix) {
  for (const key of _cache.keys()) {
    if (key.startsWith(keyPrefix)) _cache.delete(key);
  }
}

/**
 * Executa uma query SQL com parametros opcionais.
 */
async function query(text, params) {
  const res = await pool.query(text, params);
  return res;
}

async function ensureBlockedPatient() {
  try {
    await pool.query(`
      INSERT INTO patients (id, name, email, phone, cpf, birth_date, anamnesis, active)
      VALUES ('00000000-0000-0000-0021-999999999999', 'Bloqueio de Horário', 'bloqueio@sistema.com', '', '', '2000-01-01', 'Reservado para bloqueio de horários', true)
      ON CONFLICT (id) DO NOTHING
    `);
  } catch (err) {
    console.error('[Database] Erro ao criar paciente especial para bloqueios:', err.message);
  }
}
ensureBlockedPatient();

module.exports = { query, cacheGet, cacheSet, cacheClear };
