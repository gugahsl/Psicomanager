/* documentos.js - Modulo de Documentos e Modelos Personalizáveis */
'use strict';

let _documentos = [];
let _isLoadingDocs = false;

const TEMPLATES = [
  { id: 't_recibo', title: 'Recibo de Pagamento', type: 'RECEIPT', content: 'Declaramos para os devidos fins que o(a) paciente {{NOME_PACIENTE}}, nascido(a) em {{NASCIMENTO}}, realizou consulta psicoterapêutica clínica no dia {{DATA}} sob supervisão profissional de Dra. Ana Silva (CRP-06/12345), tendo efetuado o pagamento do valor de R$ 180,00.', role: 'ADMIN' },
  { id: 't_declara', title: 'Declaração de Comparecimento', type: 'CLINICAL_NOTE', content: 'Declaramos que o(a) paciente {{NOME_PACIENTE}} compareceu a atendimento psicoterapêutico no dia {{DATA}} no horário das 14:00 às 14:50.', role: 'PSYCHOLOGIST' },
  { id: 't_laudo', title: 'Laudo / Relatório Clínico', type: 'REPORT', content: 'LAUDO PSICOLÓGICO CLÍNICO\n\nIdentificação do Paciente: {{NOME_PACIENTE}}\nData de Nascimento: {{NASCIMENTO}}\n\nDescrição Clínico-Evolutiva:\nO paciente acima citado passou por acompanhamento terapêutico semanal de linha Cognitivo-Comportamental. Apresenta melhora nas queixas de ansiedade geral e superação de crises de pânico relatadas no início do processo clínico.', role: 'PSYCHOLOGIST' }
];

async function loadDocumentos() {
  _isLoadingDocs = true;
  renderDocumentos();
  try {
    const data = await DocumentsAPI.list();
    _documentos = data || [];
  } catch (err) {
    console.error('Erro ao buscar documentos:', err);
  } finally {
    _isLoadingDocs = false;
    renderDocumentos();
  }
}

document.addEventListener('openGlobalModal', function(e) {
  const { type, data, title, body } = e.detail;

  if (type === 'documento_novo') {
    title.textContent = 'Gerar Novo Documento';
    
    // Usa array real de pacientes do banco (_pacientes de pacientes.js)
    const pats = (typeof _pacientes !== 'undefined' && _pacientes.length > 0)
      ? _pacientes
      : [];
    const patOpts = pats.map(p =>
      `<option value="${p.id}">${p.name}</option>`).join('');
      
    const tempOpts = TEMPLATES.map(t =>
      `<option value="${t.id}">${t.title}</option>`).join('');

    body.innerHTML = `
      <form id="formDocumento" novalidate>
        <div id="docMsgForm" class="form-msg"></div>
        <div class="form-grid cols-2">
          <div class="form-group">
            <label class="form-label">Modelo Base</label>
            <select id="docTemplateId" class="form-select" onchange="loadTemplateText()">
              <option value="">Selecione um modelo...</option>
              ${tempOpts}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Paciente Alvo</label>
            <select name="patientId" id="docPatientId" class="form-select" onchange="autoFillDocFields()">
              <option value="">Selecione o paciente...</option>
              ${patOpts}
            </select>
          </div>
          <div class="form-group span-2">
            <label class="form-label">Título do Documento *</label>
            <input type="text" name="title" id="docTitleInput" class="form-input" placeholder="Ex: Laudo Psicologico - Mariana" required>
          </div>
          <div class="form-group span-2">
            <label class="form-label">Conteúdo do Documento *</label>
            <textarea name="content" id="docContentTextarea" class="form-textarea" rows="8" required></textarea>
            <small style="color:var(--text-3);margin-top:0.25rem;display:block">Você pode editar livremente o texto mesclado antes de salvar.</small>
          </div>
        </div>
        <div class="form-actions" style="margin-top:1.5rem">
          <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn-primary" id="btnSubmitDoc">Salvar e Emitir</button>
        </div>
      </form>
    `;
    
    // Se recebeu data por cliques na lista de templates
    if (data && data.templateId) {
      document.getElementById('docTemplateId').value = data.templateId;
      loadTemplateText();
    }

    document.getElementById('formDocumento').onsubmit = submitDocumento;
  } else if (type === 'view_doc') {
    title.textContent = data.title || 'Visualizar Documento';
    body.innerHTML = `
      <div style="background:#fff;color:#000;padding:2.5rem;border-radius:6px;font-family:serif;font-size:0.95rem;line-height:1.6;box-shadow: 0 4px 12px rgba(0,0,0,0.1)">
        <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:1rem;margin-bottom:1.5rem">
          <h2 style="margin:0;font-size:1.4rem;text-transform:uppercase">Consultório de Psicologia Clínica</h2>
          <p style="margin:0.2rem 0 0;font-size:0.8rem;color:#555">PsicoManager Gestão Integrada</p>
        </div>
        <div style="white-space:pre-wrap;min-height:280px">${data.content || ''}</div>
        <div style="margin-top:4rem;text-align:center;border-top:1px solid #ccc;padding-top:1rem;font-size:0.85rem">
          <p style="margin:0;font-weight:bold">Profissional Responsável</p>
          <p style="margin:0;color:#555">Assinatura Digital</p>
        </div>
      </div>
      <div class="form-actions" style="margin-top:1.5rem;border-top:none;padding-top:0">
        <button class="btn-secondary" onclick="closeModal()">Fechar</button>
        <button class="btn-primary" onclick="window.print()">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
          Imprimir / Salvar PDF
        </button>
      </div>
    `;
  }
});

function loadTemplateText() {
  const tid = document.getElementById('docTemplateId').value;
  const t = TEMPLATES.find(x => x.id === tid);
  const textarea = document.getElementById('docContentTextarea');
  const title = document.getElementById('docTitleInput');
  
  if (t && textarea) {
    textarea.value = t.content;
    title.value = t.title;
    autoFillDocFields();
  }
}

function autoFillDocFields() {
  const pid = document.getElementById('docPatientId').value;
  const patient = _pacientes.find(x => x.id === pid);
  const textarea = document.getElementById('docContentTextarea');
  const tid = document.getElementById('docTemplateId').value;
  const t = TEMPLATES.find(x => x.id === tid);

  if (!t || !textarea) return;

  let text = t.content;
  
  if (patient) {
    const fmtBirth = patient.birthDate ? new Date(patient.birthDate + 'T00:00:00').toLocaleDateString('pt-BR') : 'N/I';
    const today = new Date().toLocaleDateString('pt-BR');
    
    text = text.replace(/{{NOME_PACIENTE}}/g, patient.name)
               .replace(/{{NASCIMENTO}}/g, fmtBirth)
               .replace(/{{DATA}}/g, today);
               
    document.getElementById('docTitleInput').value = `${t.title} - ${patient.name}`;
  }
  
  textarea.value = text;
}

async function submitDocumento(e) {
  e.preventDefault();
  const form = e.target;
  const msg = document.getElementById('docMsgForm');
  const btn = document.getElementById('btnSubmitDoc');
  const fd = new FormData(form);

  const title = fd.get('title').trim();
  const content = fd.get('content').trim();
  const pid = fd.get('patientId');
  const templateId = document.getElementById('docTemplateId').value;
  
  const pats = (typeof _pacientes !== 'undefined') ? _pacientes : [];
  const patient = pats.find(x => x.id === pid);

  if (!title || !content || !patient) {
    msg.className = 'form-msg error';
    msg.textContent = 'Paciente, título e conteúdo são obrigatórios.';
    return;
  }

  const tBase = TEMPLATES.find(x => x.id === templateId);

  const payload = {
    patientId: patient.id,
    title: title,
    type: tBase ? tBase.type : 'REPORT',
    content: content,
    isTemplate: false
  };

  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    const saved = await DocumentsAPI.create(payload);
    _documentos.unshift({ ...saved, patient_name: patient.name }); // Merge info for UI before reload
    
    if (typeof registerAuditLog !== 'undefined') {
      registerAuditLog('GENERATE_DOCUMENT', `Emitiu documento "${payload.title}" para ${patient.name}`);
    }

    msg.className = 'form-msg success';
    msg.textContent = 'Documento emitido e armazenado no banco!';
    setTimeout(() => { closeModal(); renderDocumentos(); }, 800);
  } catch (err) {
    msg.className = 'form-msg error';
    msg.textContent = 'Erro ao salvar documento: ' + err.message;
    btn.disabled = false;
    btn.textContent = 'Salvar e Emitir';
  }
}

function renderDocumentos() {
  const tbody = document.getElementById('documentosBody');
  const tlist = document.getElementById('documentTemplatesList');

  if (tlist) {
    tlist.innerHTML = TEMPLATES.map(t => `
      <button class="template-item-btn" onclick="openModal('documento_novo', {templateId: '${t.id}'})">
        <span>${t.title}</span>
        <span class="template-badge ${t.role === 'ADMIN' ? 'admin' : 'psych'}">${t.role}</span>
      </button>
    `).join('');
  }

  if (!tbody) return;

  if (_isLoadingDocs) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-row"><div class="spinner"></div></td></tr>`;
    return;
  }

  if (_documentos.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-row">Nenhum documento emitido.</td></tr>`;
    return;
  }

  tbody.innerHTML = _documentos.map(d => `
    <tr>
      <td><span class="pat-name">${d.title}</span></td>
      <td>${d.patient_name || d.patientName || '-'}</td>
      <td><span class="badge badge-plan-completed">${d.type || '-'}</span></td>
      <td>${new Date(d.created_at || d.date).toLocaleDateString('pt-BR')}</td>
      <td>
        <div class="action-group">
          <button class="action-btn" onclick="viewDocument('${d.id}')">Visualizar</button>
          <button class="action-btn danger" onclick="deleteDocument('${d.id}')">Excluir</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function viewDocument(id) {
  const d = _documentos.find(x => x.id === id);
  if (d) {
    openModal('view_doc', d);
  }
}

async function deleteDocument(id) {
  if (!confirm('Deseja excluir este documento permanentemente?')) return;
  try {
    await DocumentsAPI.delete(id);
    const d = _documentos.find(x => x.id === id);
    _documentos = _documentos.filter(x => x.id !== id);
    if (d && typeof registerAuditLog !== 'undefined') {
      registerAuditLog('DELETE_DOCUMENT', `Excluiu o documento "${d.title}"`);
    }
    renderDocumentos();
  } catch (err) {
    alert('Erro ao excluir documento: ' + err.message);
  }
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'documentos') loadDocumentos();
});
