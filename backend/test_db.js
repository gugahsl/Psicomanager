require('dotenv').config();
const { Client } = require('pg');

// Testa projeto original
async function testOriginal() {
  const c = new Client({
    connectionString: 'postgresql://postgres:ubGPpH7nOczqTZXU@db.ryfzilnfhkrsbaezycfq.supabase.co:5432/postgres',
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 8000
  });
  try {
    await c.connect();
    const r = await c.query('SELECT COUNT(*) FROM users');
    console.log('ORIGINAL OK! Users:', r.rows[0].count);
    await c.end();
  } catch(e) {
    console.error('ORIGINAL ERRO:', e.message);
  }
}

// Testa projeto novo
async function testNew() {
  const c = new Client({
    connectionString: 'postgresql://postgres:1wuatmLNWzDyscZ5@db.merwftpnuzxhxbrisfca.supabase.co:5432/postgres',
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 8000
  });
  try {
    await c.connect();
    const r = await c.query('SELECT 1');
    console.log('NOVO OK!');
    await c.end();
  } catch(e) {
    console.error('NOVO ERRO:', e.message);
  }
}

testOriginal().then(() => testNew());
