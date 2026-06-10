/* pacientes.js - Módulo de Pacientes: CRUD real com Supabase via API REST */
'use strict';

// Cache local (sincronizado com o banco via API)
let _pacientes   = [];
let _evolucoes   = {};  // { patientId: [evolucoes] }
let _isLoading   = false;

// ============================================================
// CARREGAR PACIENTES DO BANCO DE DADOS
// ============================================================
async function loadPacientes() {
  _isLoading = true;
  renderPacientesList(); // Mostra spinner inicial

  try {
    const data = await PatientsAPI.list();
    _pacientes = (data || []).map(normalizePaciente);
    _isLoading = false; // Desliga flag ANTES de renderizar
    renderPacientesList();
  } catch (err) {
    _isLoading = false;
    showPacientesError('Erro ao carregar pacientes: ' + err.message);
  }
}

function normalizePaciente(p) {
  return {
    id:        p.id,
    name:      p.name,
    phone:     p.phone || '',
    birthDate: p.birth_date ? p.birth_date.substring(0, 10) : '',
    anamnesis: p.anamnesis || '',
    email:     p.email || '',
    cpf:       p.cpf || '',
    address:   p.address || '',
    createdAt: p.created_at
  };
}

function showPacientesError(msg) {
  const grid = document.getElementById('pacientesGrid');
  if (grid) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#fca5a5;padding:2rem 0">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom:0.5rem"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      <p>${msg}</p>
    </div>`;
  }
}

// ============================================================
// FORM: CADASTRAR / EDITAR PACIENTE
// ============================================================
function buildPacienteForm(data) {
  return `
    <form id="formPaciente" novalidate>
      ${data ? `<input type="hidden" name="id" value="${data.id}">` : ''}
      <div id="pacienteMsgForm" class="form-msg"></div>
      <div class="form-grid cols-2">
        <div class="form-group span-2">
          <label class="form-label">Nome completo *</label>
          <input type="text" name="name" class="form-input"
            placeholder="Ex: João Silva" value="${data ? escHtml(data.name) : ''}" required>
        </div>
        <div class="form-group">
          <label class="form-label">Telefone / WhatsApp</label>
          <input type="tel" name="phone" class="form-input"
            placeholder="(11) 99999-9999" value="${data && data.phone ? escHtml(data.phone) : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Data de Nascimento *</label>
          <input type="date" name="birthDate" class="form-input"
            value="${data ? data.birthDate : ''}" required>
        </div>
        <div class="form-group">
          <label class="form-label">E-mail</label>
          <input type="email" name="email" class="form-input"
            placeholder="email@exemplo.com" value="${data && data.email ? escHtml(data.email) : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">CPF</label>
          <input type="text" name="cpf" class="form-input"
            placeholder="000.000.000-00" value="${data && data.cpf ? escHtml(data.cpf) : ''}">
        </div>
        <div class="form-group span-2">
          <label class="form-label">Endereço</label>
          <input type="text" name="address" class="form-input"
            placeholder="Rua, número, bairro, cidade" value="${data && data.address ? escHtml(data.address) : ''}">
        </div>
        <div class="form-group span-2">
          <label class="form-label">Anamnese / Histórico Clínico</label>
          <textarea name="anamnesis" class="form-textarea" rows="4"
            placeholder="Descreva o histórico clínico, queixas principais...">${data && data.anamnesis ? escHtml(data.anamnesis) : ''}</textarea>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn-primary" id="btnSubmitPaciente">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
          ${data ? 'Salvar alterações' : 'Cadastrar paciente'}
        </button>
      </div>
    </form>`;
}

async function submitPaciente(e) {
  e.preventDefault();
  const form = e.target;
  const msg  = document.getElementById('pacienteMsgForm');
  const btn  = document.getElementById('btnSubmitPaciente');

  const fd = new FormData(form);
  const payload = {
    id:        fd.get('id'),
    name:      fd.get('name').trim(),
    phone:     fd.get('phone').trim(),
    birthDate: fd.get('birthDate'),
    birth_date: fd.get('birthDate'),
    anamnesis: fd.get('anamnesis').trim(),
    email:     fd.get('email').trim(),
    cpf:       fd.get('cpf').trim(),
    address:   fd.get('address').trim()
  };

  if (!payload.name || !payload.birthDate) {
    msg.className = 'form-msg error';
    msg.textContent = 'Nome e Data de Nascimento são obrigatórios.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';
  msg.className = 'form-msg';

  try {
    let saved;
    if (payload.id) {
      saved = await PatientsAPI.update(payload.id, payload);
      const idx = _pacientes.findIndex(p => p.id === payload.id);
      if (idx !== -1) _pacientes[idx] = normalizePaciente({ ...saved, birth_date: saved.birth_date || payload.birthDate });
      logPatientAction('EDIT_PATIENT', `Atualizou dados de ${payload.name}`);
    } else {
      saved = await PatientsAPI.create(payload);
      _pacientes.unshift(normalizePaciente(saved));
      logPatientAction('CREATE_PATIENT', `Cadastrou o paciente ${payload.name}`);
    }

    msg.className = 'form-msg success';
    msg.textContent = 'Paciente salvo com sucesso!';
    setTimeout(() => { closeModal(); renderPacientesList(); }, 700);

  } catch (err) {
    msg.className = 'form-msg error';
    msg.textContent = 'Erro ao salvar: ' + err.message;
    btn.disabled = false;
    btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> ${payload.id ? 'Salvar alterações' : 'Cadastrar paciente'}`;
  }
}

// ============================================================
// VIEW ANAMNESE E PRONTUÁRIO (EVOLUÇÕES)
// ============================================================
async function buildAnamneseView(data) {
  const age = data.birthDate
    ? Math.floor((new Date() - new Date(data.birthDate + 'T00:00:00')) / 3.156e+10)
    : '-';
  const fmtBirth = data.birthDate
    ? new Date(data.birthDate + 'T00:00:00').toLocaleDateString('pt-BR')
    : '-';

  // Carrega evoluções do banco se ainda não estão em cache
  if (!_evolucoes[data.id]) {
    try {
      const evs = await PatientsAPI.listEvolutions(data.id);
      _evolucoes[data.id] = evs || [];
    } catch {
      _evolucoes[data.id] = [];
    }
  }

  const evs = _evolucoes[data.id] || [];
  const timelineHTML = evs.length === 0
    ? `<p style="color:var(--text-3);font-size:0.8rem;font-style:italic">Nenhuma evolução registrada.</p>`
    : evs.map(ev => `
        <div class="timeline-item">
          <div class="timeline-date">${new Date(ev.session_date || ev.created_at).toLocaleDateString('pt-BR')} às ${new Date(ev.session_date || ev.created_at).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'})}</div>
          <div class="timeline-title">${escHtml(ev.title)}</div>
          <div class="timeline-content">${escHtml(ev.content || ev.text || '')}</div>
        </div>
      `).join('');

  return `
    <div style="display:grid;grid-template-columns: 1fr 1fr; gap: 1.5rem; max-width:850px">
      <!-- Coluna da Anamnese -->
      <div>
        <h3 style="color:#fff;font-size:0.95rem;margin-bottom:0.8rem;border-bottom:1px solid rgba(255,255,255,0.05);padding-bottom:0.3rem">Dados Gerais & Anamnese</h3>
        <div class="form-group" style="margin-bottom:0.6rem">
          <span class="form-label" style="font-size:0.75rem">Nome</span>
          <p style="color:#fff;font-weight:600;font-size:0.9rem">${escHtml(data.name)}</p>
        </div>
        <div class="form-group cols-2" style="display:grid;grid-template-columns:1fr 1fr;gap:0.8rem;margin-bottom:0.6rem">
          <div>
            <span class="form-label" style="font-size:0.75rem">Nascimento</span>
            <p style="color:var(--text-1);font-size:0.85rem">${fmtBirth}</p>
          </div>
          <div>
            <span class="form-label" style="font-size:0.75rem">Idade</span>
            <p style="color:var(--text-1);font-size:0.85rem">${age} anos</p>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0.6rem">
          <span class="form-label" style="font-size:0.75rem">Telefone</span>
          <p style="color:var(--text-1);font-size:0.85rem">${data.phone || 'Não informado'}</p>
        </div>
        ${data.email ? `<div class="form-group" style="margin-bottom:0.6rem">
          <span class="form-label" style="font-size:0.75rem">E-mail</span>
          <p style="color:var(--text-1);font-size:0.85rem">${escHtml(data.email)}</p>
        </div>` : ''}
        <div class="form-group">
          <span class="form-label" style="font-size:0.75rem">Anamnese Clínica</span>
          <div style="background:rgba(255,255,255,.02);border:1px solid var(--border);border-radius:8px;padding:0.75rem;margin-top:0.3rem;color:var(--text-2);font-size:0.78rem;line-height:1.5;max-height:160px;overflow-y:auto">
            ${data.anamnesis ? escHtml(data.anamnesis) : '<em style="color:var(--text-3)">Nenhuma anamnese registrada.</em>'}
          </div>
        </div>
        <div style="margin-top:1.5rem;display:flex;gap:0.5rem">
          <button class="btn-secondary" onclick="closeModal()">Fechar</button>
          <button class="btn-primary" onclick="editPaciente('${data.id}')">Editar Paciente</button>
        </div>
      </div>
      
      <!-- Coluna de Evoluções -->
      <div style="border-left:1px solid rgba(255,255,255,0.05);padding-left:1.5rem">
        <h3 style="color:#fff;font-size:0.95rem;margin-bottom:0.8rem;border-bottom:1px solid rgba(255,255,255,0.05);padding-bottom:0.3rem">Evoluções Clínicas (${evs.length})</h3>
        
        <div class="timeline-container" style="max-height:220px;margin-bottom:1rem">
          ${timelineHTML}
        </div>
        
        <!-- Formulário Rápido de Evolução -->
        <div style="background:rgba(255,255,255,0.02);border:1px solid var(--border);border-radius:10px;padding:0.8rem">
          <h4 style="font-size:0.78rem;color:#fff;margin-bottom:0.4rem">Adicionar Nova Evolução</h4>
          <div id="evolutionMsg" class="form-msg" style="margin-bottom:0.4rem"></div>
          <input type="text" id="newEvTitle" class="form-input" style="padding:0.35rem 0.6rem;font-size:0.75rem;margin-bottom:0.4rem" placeholder="Título da sessão (Ex: Sessão 3)">
          <textarea id="newEvText" class="form-textarea" rows="2" style="font-size:0.75rem;padding:0.4rem 0.6rem;margin-bottom:0.4rem" placeholder="Escreva observações clínicas da sessão..."></textarea>
          <button type="button" class="btn-primary" style="padding:0.35rem 0.7rem;font-size:0.72rem" id="btnSaveEvolution" onclick="submitEvolution('${data.id}')">
            Salvar Evolução
          </button>
        </div>
      </div>
    </div>`;
}

async function submitEvolution(patientId) {
  const title   = document.getElementById('newEvTitle').value.trim();
  const content = document.getElementById('newEvText').value.trim();
  const msgEl   = document.getElementById('evolutionMsg');
  const btn     = document.getElementById('btnSaveEvolution');

  if (!title || !content) {
    msgEl.className = 'form-msg error';
    msgEl.textContent = 'Preencha o título e as observações.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';
  msgEl.className = 'form-msg';

  try {
    const saved = await PatientsAPI.createEvolution(patientId, {
      title,
      content,
      session_date: new Date().toISOString()
    });

    // Atualiza cache local
    if (!_evolucoes[patientId]) _evolucoes[patientId] = [];
    _evolucoes[patientId].unshift(saved);

    logPatientAction('ADD_EVOLUTION', `Nova evolução para prontuário ${patientId}`);

    // Recarrega a view do prontuário
    const patient = _pacientes.find(p => p.id === patientId);
    if (patient) {
      const body = document.getElementById('modalBody');
      body.innerHTML = '<div style="text-align:center;padding:2rem"><div class="spinner"></div></div>';
      body.innerHTML = await buildAnamneseView(patient);
    }
  } catch (err) {
    msgEl.className = 'form-msg error';
    msgEl.textContent = 'Erro ao salvar: ' + err.message;
    btn.disabled = false;
    btn.textContent = 'Salvar Evolução';
  }
}

// ============================================================
// RENDER CARDS DE PACIENTES
// ============================================================
function renderPacientesList() {
  const grid   = document.getElementById('pacientesGrid');
  const search = (document.getElementById('searchPaciente')?.value || '').toLowerCase();

  if (!grid) return;

  if (_isLoading) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:3rem 0"><div class="spinner"></div><p style="color:var(--text-2);margin-top:1rem">Carregando pacientes...</p></div>`;
    return;
  }

  const list = search
    ? _pacientes.filter(p => p.name.toLowerCase().includes(search))
    : _pacientes;

  if (list.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-2);padding:3rem 0">
      ${search
        ? `Nenhum paciente encontrado para "<strong>${escHtml(search)}</strong>".`
        : 'Nenhum paciente cadastrado ainda. Clique em <strong>Novo Paciente</strong> para começar.'}
    </div>`;
    return;
  }

  const fmtBirth = dt => dt
    ? new Date(dt + 'T00:00:00').toLocaleDateString('pt-BR')
    : '-';

  grid.innerHTML = list.map(p => {
    const initials = p.name.split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase();
    return `
      <article class="patient-card">
        <div class="patient-card-header">
          <div class="patient-avatar">${initials}</div>
          <div class="patient-card-info">
            <p class="pat-name">${escHtml(p.name)}</p>
            <p class="pat-detail">
              ${p.phone || 'Sem telefone'} &bull; Nasc. ${fmtBirth(p.birthDate)}
            </p>
          </div>
        </div>
        <div class="patient-card-body">
          ${p.anamnesis ? escHtml(p.anamnesis.substring(0, 120)) + (p.anamnesis.length > 120 ? '...' : '') : '<em>Anamnese não registrada.</em>'}
        </div>
        <div class="patient-card-footer">
          <span style="margin-right:auto;font-size:0.75rem;color:var(--text-3);align-self:center">
            ${p.email ? escHtml(p.email) : ''}
          </span>
          <button class="action-btn" onclick="viewAnamnese('${p.id}')" title="Ver prontuário">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            Prontuário
          </button>
          <button class="action-btn" onclick="editPaciente('${p.id}')" title="Editar">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            Editar
          </button>
          <button class="action-btn danger" onclick="deletePaciente('${p.id}', '${escHtml(p.name)}')" title="Remover">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
            Remover
          </button>
        </div>
      </article>`;
  }).join('');
}

// ============================================================
// AÇÕES
// ============================================================
function editPaciente(id) {
  closeModal();
  setTimeout(() => {
    const item = _pacientes.find(p => p.id === id);
    if (item) openModal('paciente', item);
  }, 150);
}

async function viewAnamnese(id) {
  const item = _pacientes.find(p => p.id === id);
  if (!item) return;

  // Abre modal com loading
  const overlay = document.getElementById('modalOverlay');
  const title   = document.getElementById('modalTitle');
  const body    = document.getElementById('modalBody');
  overlay.classList.remove('hidden');
  title.textContent = 'Prontuário — ' + item.name;
  body.innerHTML = '<div style="text-align:center;padding:3rem"><div class="spinner"></div></div>';

  logPatientAction('ACCESS_CLINICAL_RECORD', `Acessou prontuário de ${item.name}`);

  const html = await buildAnamneseView(item);
  body.innerHTML = html;
}

async function deletePaciente(id, name) {
  if (!confirm(`Confirmar remoção do paciente "${name}"? Esta ação não pode ser desfeita.`)) return;

  try {
    await PatientsAPI.delete(id);
    _pacientes = _pacientes.filter(p => p.id !== id);
    logPatientAction('DELETE_PATIENT', `Removeu o paciente ${name}`);
    renderPacientesList();
  } catch (err) {
    alert('Erro ao remover paciente: ' + err.message);
  }
}

// ============================================================
// UTILIDADES
// ============================================================
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function logPatientAction(action, details) {
  if (typeof registerAuditLog !== 'undefined') {
    registerAuditLog(action, details);
  }
}

// ============================================================
// INICIALIZAÇÃO
// ============================================================
document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'pacientes') {
    loadPacientes();
  }
});
