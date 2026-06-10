/* convenios.js - Modulo de Convenios e Repasses */
'use strict';

let _convenios = [];
let _isLoadingConv = false;

async function loadConvenios() {
  _isLoadingConv = true;
  renderConvenios();
  try {
    const data = await ConveniosAPI.list();
    _convenios = data || [];
  } catch (err) {
    console.error('Erro ao buscar convênios:', err);
  } finally {
    _isLoadingConv = false;
    renderConvenios();
  }
}

document.addEventListener('openGlobalModal', function(e) {
  const { type, data, title, body } = e.detail;

  if (type === 'convenio') {
    title.textContent = 'Novo Convênio / Operadora';
    body.innerHTML = `
      <form id="formConvenio" novalidate>
        <div id="convenioMsgForm" class="form-msg"></div>
        <div class="form-grid cols-2">
          <div class="form-group span-2">
            <label class="form-label">Nome do Convênio *</label>
            <input type="text" name="name" class="form-input" placeholder="Ex: Bradesco Saude" required>
          </div>
          <div class="form-group">
            <label class="form-label">Taxa de Repasse / Reembolso (R$)</label>
            <input type="number" name="reimbursementRate" class="form-input" placeholder="90.00" step="0.01" value="90.00">
          </div>
          <div class="form-group">
            <label class="form-label">Coparticipação do Paciente (%)</label>
            <input type="number" name="copayPercent" class="form-input" placeholder="30" min="0" max="100" value="30">
          </div>
          <div class="form-group span-2">
            <label class="form-label">Regras Específicas / Observações</label>
            <textarea name="rules" class="form-textarea" rows="3" placeholder="Restricoes, limite de sessoes, formas de envio de guias..."></textarea>
          </div>
        </div>
        <div class="form-actions" style="margin-top:1.5rem">
          <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn-primary" id="btnSubmitConv">Salvar Convênio</button>
        </div>
      </form>
    `;
    document.getElementById('formConvenio').onsubmit = submitConvenio;
  }
});

async function submitConvenio(e) {
  e.preventDefault();
  const form = e.target;
  const msg = document.getElementById('convenioMsgForm');
  const btn = document.getElementById('btnSubmitConv');
  const fd = new FormData(form);

  const payload = {
    name: fd.get('name').trim(),
    reimbursementRate: parseFloat(fd.get('reimbursementRate')) || 0,
    copayPercent: parseFloat(fd.get('copayPercent')) || 0,
    rules: fd.get('rules').trim()
  };

  if (!payload.name) {
    msg.className = 'form-msg error';
    msg.textContent = 'Nome do convênio é obrigatório.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    const saved = await ConveniosAPI.create(payload);
    _convenios.unshift(saved);
    
    if (typeof registerAuditLog !== 'undefined') {
      registerAuditLog('CREATE_CONVENIO', `Cadastrou o convenio "${payload.name}" com reembolso R$ ${payload.reimbursementRate.toFixed(2)}`);
    }

    msg.className = 'form-msg success';
    msg.textContent = 'Convênio cadastrado com sucesso!';
    setTimeout(() => { closeModal(); renderConvenios(); }, 800);
  } catch (err) {
    msg.className = 'form-msg error';
    msg.textContent = 'Erro ao salvar: ' + err.message;
    btn.disabled = false;
    btn.textContent = 'Salvar Convênio';
  }
}

function renderConvenios() {
  const grid = document.getElementById('conveniosGrid');
  if (!grid) return;

  if (_isLoadingConv) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:3rem 0"><div class="spinner" style="margin:0 auto"></div></div>`;
    return;
  }

  if (_convenios.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-2);padding:3rem 0">Nenhum convênio cadastrado.</div>`;
    return;
  }

  grid.innerHTML = _convenios.map(c => {
    // Calculo demonstrativo para uma sessao padrao de R$ 250,00
    const baseSessionPrice = 250.00;
    
    // DB values might come as string if they are numeric in PG
    const copayPct = parseFloat(c.copay_percent || c.copayPercent || 0);
    const reimbRate = parseFloat(c.reimbursement_rate || c.reimbursementRate || 0);
    
    const copayAmount = baseSessionPrice * (copayPct / 100);

    return `
      <article class="patient-card">
        <div class="patient-card-header" style="border-bottom:none;padding-bottom:0">
          <div class="patient-avatar" style="background:linear-gradient(135deg, var(--violet), var(--pink))">C</div>
          <div class="patient-card-info">
            <p class="pat-name">${c.name}</p>
            <p class="pat-detail">Regras de Coparticipação & Repasse</p>
          </div>
        </div>
        <div class="patient-card-body" style="background:none;border:none;padding:0.5rem 1rem 1rem">
          <div style="display:flex;flex-direction:column;gap:0.4rem;font-size:0.78rem;color:var(--text-2)">
            <div>Repasse da Operadora: <strong style="color:#34d399">R$ ${reimbRate.toFixed(2)}</strong></div>
            <div>Coparticipação Paciente: <strong>${copayPct}%</strong> (${copayPct > 0 ? `R$ ${copayAmount.toFixed(2)} estim.` : 'Isento'})</div>
            <div style="border-top:1px solid rgba(255,255,255,0.05);padding-top:0.4rem;color:var(--text-3);font-style:italic">
              ${c.rules || 'Sem regras particulares descritas.'}
            </div>
          </div>
        </div>
        <div class="patient-card-footer" style="padding:0.8rem 1rem">
          <button class="action-btn danger" onclick="deleteConvenio('${c.id}')">Excluir</button>
        </div>
      </article>
    `;
  }).join('');
}

async function deleteConvenio(id) {
  if (!confirm('Deseja excluir este convênio? Pacientes associados perderão o vínculo.')) return;
  try {
    await ConveniosAPI.delete(id);
    const c = _convenios.find(x => x.id === id);
    _convenios = _convenios.filter(x => x.id !== id);
    if (c && typeof registerAuditLog !== 'undefined') {
      registerAuditLog('DELETE_CONVENIO', `Removeu o convenio "${c.name}"`);
    }
    renderConvenios();
  } catch (err) {
    alert('Erro ao excluir convênio: ' + err.message);
  }
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'convenios') loadConvenios();
});
