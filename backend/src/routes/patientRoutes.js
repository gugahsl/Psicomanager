// patientRoutes.js - CRUD completo de pacientes com banco de dados
const router = require('express').Router();
const { query } = require('../config/database');
const auth   = require('../middlewares/authMiddleware');
const role   = require('../middlewares/roleMiddleware');
const { logAudit } = require('../services/auditService');

router.use(auth);

// GET /api/patients - Listar todos os pacientes
router.get('/', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, phone, birth_date, anamnesis, email, cpf, address, active, created_at
       FROM patients
       WHERE active = true
       ORDER BY name ASC`
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('[Patients] List error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao buscar pacientes.' });
  }
});

// GET /api/patients/:id - Buscar paciente por ID
router.get('/:id', async (req, res) => {
  try {
    const result = await query(
      'SELECT * FROM patients WHERE id = $1 AND active = true',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Paciente nao encontrado.' });
    }
    const patient = result.rows[0];

    // Grava log de auditoria
    await logAudit(req.user.id, 'ACCESS_CLINICAL_RECORD', `Acessou dados e anamnese de ${patient.name}.`, req);

    return res.json({ success: true, data: patient });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao buscar paciente.' });
  }
});

// POST /api/patients - Criar novo paciente
router.post('/', async (req, res) => {
  try {
    const { name, phone, birth_date, birthDate, anamnesis, email, cpf, address } = req.body;
    const finalBirthDate = birth_date || birthDate;

    if (!name || !finalBirthDate) {
      return res.status(400).json({ success: false, error: 'Nome e data de nascimento sao obrigatorios.' });
    }

    const result = await query(
      `INSERT INTO patients (name, phone, birth_date, anamnesis, email, cpf, address, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)
       RETURNING id, name, phone, birth_date, anamnesis, email, cpf, address, created_at`,
      [name.trim(), phone || null, finalBirthDate, anamnesis || null, email || null, cpf || null, address || null]
    );

    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('[Patients] Create error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao cadastrar paciente: ' + err.message });
  }
});

// PUT /api/patients/:id - Atualizar paciente
router.put('/:id', async (req, res) => {
  try {
    const { name, phone, birth_date, birthDate, anamnesis, email, cpf, address } = req.body;
    const finalBirthDate = birth_date || birthDate;

    if (!name || !finalBirthDate) {
      return res.status(400).json({ success: false, error: 'Nome e data de nascimento sao obrigatorios.' });
    }

    const result = await query(
      `UPDATE patients
       SET name=$1, phone=$2, birth_date=$3, anamnesis=$4, email=$5, cpf=$6, address=$7, updated_at=NOW()
       WHERE id=$8 AND active=true
       RETURNING id, name, phone, birth_date, anamnesis, email, cpf, address, updated_at`,
      [name.trim(), phone || null, finalBirthDate, anamnesis || null, email || null, cpf || null, address || null, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Paciente nao encontrado.' });
    }
    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('[Patients] Update error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao atualizar paciente.' });
  }
});

// DELETE /api/patients/:id - Soft delete
router.delete('/:id', async (req, res) => {
  try {
    const result = await query(
      'UPDATE patients SET active=false, updated_at=NOW() WHERE id=$1 AND active=true RETURNING id',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Paciente nao encontrado.' });
    }
    return res.json({ success: true, data: { message: 'Paciente removido com sucesso.' } });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao remover paciente.' });
  }
});

// GET /api/patients/:id/evolutions - Apenas PSYCHOLOGIST e ADMIN
router.get('/:id/evolutions', role('PSYCHOLOGIST', 'ADMIN'), async (req, res) => {
  try {
    const result = await query(
      `SELECT id, patient_id, session_date, title, content, created_at
       FROM clinical_evolutions
       WHERE patient_id = $1
       ORDER BY session_date DESC`,
      [req.params.id]
    );

    // Busca nome do paciente para deixar o log rico
    const patientRes = await query('SELECT name FROM patients WHERE id = $1', [req.params.id]);
    const patientName = patientRes.rows[0]?.name || 'Paciente';
    await logAudit(req.user.id, 'ACCESS_CLINICAL_RECORD', `Acessou histórico de evoluções clínicas de ${patientName}.`, req);

    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Erro ao buscar evoluções.' });
  }
});

// POST /api/patients/:id/evolutions - Apenas PSYCHOLOGIST
router.post('/:id/evolutions', role('PSYCHOLOGIST', 'ADMIN'), async (req, res) => {
  try {
    const { title, content, session_date } = req.body;
    if (!title || !content) {
      return res.status(400).json({ success: false, error: 'Titulo e conteudo sao obrigatorios.' });
    }
    const result = await query(
      `INSERT INTO clinical_evolutions (patient_id, title, content, session_date, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, patient_id, title, content, session_date, created_at`,
      [req.params.id, title, content, session_date || new Date().toISOString(), req.user.id]
    );
    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('[Evolutions] Create error:', err.message);
    return res.status(500).json({ success: false, error: 'Erro ao salvar evolução.' });
  }
});

module.exports = router;
