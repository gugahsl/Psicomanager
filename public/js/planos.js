/* planos.js - Modulo de Planos e Pacotes por Cliente */
'use strict';

let _planos = [];
let _isLoadingPlanos = false;

async function loadPlanos() {
  _isLoadingPlanos = true;
  renderPlanos();
  try {
    const data = await PlansAPI.list();
    _planos = data || [];
  } catch (err) {
    console.error('Erro ao buscar planos:', err);
  } finally {
    _isLoadingPlanos = false;
    renderPlanos();
  }
}

document.addEventListener('openGlobalModal', function(e) {
  const { type, data, title, body } = e.detail;

  if (type === 'plano_pacote') {
    title.textContent = 'Novo Pacote / Plano de Sessões';
    
    const pats = (typeof _pacientes !== 'undefined' && _pacientes.length > 0) ? _pacientes : [];
    const patOpts = pats.map(p =>
      `<option value="${p.id}">${p.name}</option>`).join('');

    body.innerHTML = `
      <form id="formPlano" novalidate>
        <div id="planoMsgForm" class="form-msg"></div>
        <div class="form-grid cols-2">
          <div class="form-group">
            <label class="form-label">Paciente *</label>
            <select name="patientId" id="planoPatientId" class="form-select" required>
              <option value="">Selecione...</option>
              ${patOpts}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Nome do Pacote *</label>
            <input type="text" name="name" class="form-input" placeholder="Ex: Pacote Ansiedade 10 Sessoes" required>
          </div>
          <div class="form-group">
            <label class="form-label">Total de Sessões</label>
            <input type="number" name="totalSessions" id="planoTotal" class="form-input" value="10" min="2" max="50" oninput="recalcPlanPrice()">
          </div>
          <div class="form-group">
            <label class="form-label">Desconto (%)</label>
            <input type="number" name="discountPercent" id="planoDisc" class="form-input" value="10" min="0" max="90" oninput="recalcPlanPrice()">
          </div>
          <div class="form-group span-2">
            <label class="form-label">Valor Total Estimado (R$)</label>
            <input type="number" name="price" id="planoPrice" class="form-input" value="2250" readonly>
            <small style="color:var(--text-3);margin-top:0.25rem;display:block">Calculado com base em R$ 250,00 por sessão com o desconto aplicado.</small>
          </div>
        </div>
        <div class="form-actions" style="margin-top:1.5rem">
          <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn-primary" id="btnSubmitPlano">Criar Pacote</button>
        </div>
      </form>
    `;
    document.getElementById('formPlano').onsubmit = submitPlano;
  }
});

function recalcPlanPrice() {
  const total = parseInt(document.getElementById('planoTotal').value) || 0;
  const disc = parseFloat(document.getElementById('planoDisc').value) || 0;
  const valRaw = total * 250.00;
  const valFin = valRaw - (valRaw * (disc / 100));
  document.getElementById('planoPrice').value = valFin.toFixed(2);
}

async function submitPlano(e) {
  e.preventDefault();
  const form = e.target;
  const msg = document.getElementById('planoMsgForm');
  const btn = document.getElementById('btnSubmitPlano');
  const fd = new FormData(form);

  const patientId = fd.get('patientId');
  const pats = (typeof _pacientes !== 'undefined') ? _pacientes : [];
  const patient = pats.find(p => p.id === patientId);

  const payload = {
    patientId: patientId,
    patientName: patient ? patient.name : 'Paciente',
    name: fd.get('name').trim(),
    totalSessions: parseInt(fd.get('totalSessions')) || 10,
    usedSessions: 0,
    discountPercent: parseFloat(fd.get('discountPercent')) || 0,
    price: parseFloat(fd.get('price')) || 0,
    status: 'ACTIVE'
  };

  if (!payload.patientId || !payload.name) {
    msg.className = 'form-msg error';
    msg.textContent = 'Preencha o paciente e o nome do pacote.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    const saved = await PlansAPI.create(payload);
    _planos.unshift({ ...saved, patient_name: payload.patientName }); // Merge client data for UI until reload
    
    if (typeof registerAuditLog !== 'undefined') {
      registerAuditLog('CREATE_PLAN', `Criou pacote "${payload.name}" para ${payload.patientName}`);
    }

    msg.className = 'form-msg success';
    msg.textContent = 'Pacote criado com sucesso!';
    setTimeout(() => { closeModal(); renderPlanos(); }, 800);
  } catch (err) {
    msg.className = 'form-msg error';
    msg.textContent = 'Erro ao salvar: ' + err.message;
    btn.disabled = false;
    btn.textContent = 'Criar Pacote';
  }
}

function renderPlanos() {
  const grid = document.getElementById('planosGrid');
  if (!grid) return;

  if (_isLoadingPlanos) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:3rem 0"><div class="spinner" style="margin:0 auto"></div></div>`;
    return;
  }

  if (_planos.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-2);padding:3rem 0">Nenhum pacote ativo cadastrado.</div>`;
    return;
  }

  grid.innerHTML = _planos.map(p => {
    // DB names might differ slightly from mock
    const tSess = p.total_sessions || p.totalSessions || 10;
    const uSess = p.used_sessions || p.usedSessions || 0;
    const patName = p.patient_name || p.patientName || 'Paciente';
    const discPct = p.discount_percent || p.discountPercent || 0;
    const price = parseFloat(p.price || 0);

    const remains = tSess - uSess;
    const progressPct = Math.round((uSess / tSess) * 100);
    const active = p.status === 'ACTIVE';
    const statusBadge = active ? `<span class="badge badge-plan-active">Ativo</span>` : `<span class="badge badge-plan-completed">Concluído</span>`;
    
    return `
      <article class="patient-card">
        <div class="patient-card-header" style="border-bottom:none;padding-bottom:0">
          <div class="patient-avatar" style="background:linear-gradient(135deg, var(--emerald), var(--violet))">P</div>
          <div class="patient-card-info">
            <p class="pat-name">${patName}</p>
            <p class="pat-detail">${p.name}</p>
          </div>
        </div>
        <div class="patient-card-body" style="background:none;border:none;padding:0.5rem 1rem 1rem">
          <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--text-2);margin-bottom:0.25rem">
            <span>Sessões Utilizadas: <strong>${uSess}/${tSess}</strong></span>
            <span>Saldo: <strong>${remains} sessoes</strong></span>
          </div>
          <div class="bar-track" aria-label="Progresso do pacote" style="height:8px;margin-bottom:0.8rem">
            <div class="bar-fill" style="width: ${progressPct}%; background:linear-gradient(90deg, var(--violet), var(--pink))"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--text-3)">
            <span>Valor: R$ ${price.toFixed(2)} (${discPct}% desc)</span>
            <span>Status: ${statusBadge}</span>
          </div>
        </div>
        <div class="patient-card-footer" style="padding:0.8rem 1rem">
          <button class="action-btn danger" onclick="deletePlan('${p.id}')">Excluir</button>
        </div>
      </article>
    `;
  }).join('');
}

async function deletePlan(id) {
  if (!confirm('Excluir este plano definitivamente?')) return;
  try {
    await PlansAPI.delete(id);
    const p = _planos.find(x => x.id === id);
    _planos = _planos.filter(x => x.id !== id);
    if (p && typeof registerAuditLog !== 'undefined') {
      registerAuditLog('DELETE_PLAN', `Excluiu pacote "${p.name}"`);
    }
    renderPlanos();
  } catch (err) {
    alert('Erro ao excluir plano: ' + err.message);
  }
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'planos') loadPlanos();
});
