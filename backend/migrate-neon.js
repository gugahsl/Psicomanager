// migrate-neon.js - Cria todas as tabelas no banco Neon.tech
require('dotenv').config();
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const sql = fs.readFileSync(path.join(__dirname, '../database/schema.sql'), 'utf8');

async function migrate() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    console.log('Conectando ao Neon.tech...');
    await client.connect();
    console.log('Conectado com sucesso!');

    console.log('Criando tabelas e inserindo dados...');
    await client.query(sql);
    console.log('');
    console.log('========================================');
    console.log('  BANCO DE DADOS CRIADO COM SUCESSO!');
    console.log('  Acesse: http://localhost:5006/login');
    console.log('  Email:  admin@psicomanager.com');
    console.log('  Senha:  123456');
    console.log('========================================');
  } catch (err) {
    console.error('ERRO ao criar banco:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

migrate();
