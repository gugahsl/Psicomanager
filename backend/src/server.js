// server.js - Ponto de entrada principal do servidor Express
const path    = require('path');
const express = require('express');
const cors    = require('cors');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 5006;

// -------------------------------------------------------
// Middlewares globais
// -------------------------------------------------------
app.use(cors());
app.use(express.json());

// Serve a pasta public/ como arquivos estaticos (frontend)
app.use(express.static(path.join(__dirname, '../../public')));

// -------------------------------------------------------
// Rota da pagina de login (nao autenticada)
// -------------------------------------------------------
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, '../../public/login.html'));
});

// -------------------------------------------------------
// Rotas da API (backend)
// -------------------------------------------------------
const authRoutes = require('./routes/authRoutes');
const patientRoutes = require('./routes/patientRoutes');
const appointmentRoutes = require('./routes/appointmentApiRoutes');
const userRoutes = require('./routes/userRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const roomRoutes = require('./routes/roomRoutes');
const convenioRoutes = require('./routes/convenioRoutes');
const planRoutes = require('./routes/planRoutes');
const documentRoutes = require('./routes/documentRoutes');
const calendarRoutes = require('./routes/calendarRoutes');
const reportRoutes = require('./routes/reportRoutes');
const reminderRoutes = require('./routes/reminderRoutes');
const auditRoutes = require('./routes/auditRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/users', userRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/convenios', convenioRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/audit-logs', auditRoutes);

// Health check
app.get('/api/status', (req, res) => {
  res.json({ status: 'online', message: 'API PsicoManager rodando.', version: '2.0.0' });
});

// -------------------------------------------------------
// SPA Fallback - Serve o index.html para todas as rotas
// nao mapeadas (exceto /login)
// -------------------------------------------------------
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../../public/index.html'));
});

// -------------------------------------------------------
// Handler global de erros
// -------------------------------------------------------
app.use((err, req, res, next) => {
  console.error('[Server Error]', err.stack);
  res.status(500).json({ success: false, error: 'Erro interno no servidor.' });
});

// -------------------------------------------------------
// Inicializacao
// -------------------------------------------------------
app.listen(PORT, () => {
  console.log(`\n========================================`);
  console.log(`  PsicoManager API rodando na porta ${PORT}`);
  console.log(`  Dashboard: http://localhost:${PORT}`);
  console.log(`  Login:     http://localhost:${PORT}/login`);
  console.log(`========================================\n`);
});
