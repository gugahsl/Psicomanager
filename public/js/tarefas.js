/* tarefas.js - Módulo de Quadro Kanban de Tarefas */
'use strict';

let _tarefas = [
  { id: 'tk1', title: 'Enviar formulário de ansiedade (BAI)', desc: 'Paciente Mariana Oliveira deve responder antes da próxima consulta.', status: 'TODO', patient: 'Mariana Oliveira' },
  { id: 'tk2', title: 'Preparar ficha de anamnese', desc: 'Dra. Ana Silva precisa preencher o prontuário da primeira consulta.', status: 'IN_PROGRESS', patient: 'Bruno Henrique' },
  { id: 'tk3', title: 'Verificar recebimento PIX', desc: 'Confirmar faturamento do pacote de Mariana com o financeiro.', status: 'DONE', patient: 'Mariana Oliveira' }
];

// NOTA: Usa evento 'tarefa_nova' para não conflitar com 'sala' de espacos.js
document.addEventListener('openGlobalModal', function(e) {
  const { type, data, title, body } = e.detail;

  if (type === 'tarefa_nova') {
    title.textContent = data && data.id ? 'Editar Tarefa' : 'Criar Nova Tarefa';

    // Usa _pacientes do módulo pacientes.js (array real do banco) com fallback
    const pats = (typeof _pacientes !== 'undefined' && _pacientes.length > 0)
      ? _pacientes
      : [];
    const patOpts = pats.map(p =>
      `<option value="${p.name}" ${data && data.patient === p.name ? 'selected' : ''}>${p.name}</option>`
    ).join('');

    body.innerHTML = `
      <form id="formTarefa" novalidate>
        ${data && data.id ? `<input type="hidden" name="id" value="${data.id}">` : ''}
        <div id="tarefaMsgForm" class="form-msg"></div>
        <div class="form-grid cols-2">
          <div class="form-group span-2">
            <label class="form-label">Título da Tarefa *</label>
            <input type="text" name="title" class="form-input"
              placeholder="Ex: Ligar para confirmar consulta"
              value="${data ? (data.title || '') : ''}" required>
          </div>
          <div class="form-group">
            <label class="form-label">Paciente Relacionado (Opcional)</label>
            <select name="patient" class="form-select">
              <option value="-">Nenhum</option>
              ${patOpts}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select name="status" class="form-select">
              <option value="TODO"        ${!data || data.status === 'TODO'        ? 'selected' : ''}>A Fazer</option>
              <option value="IN_PROGRESS" ${data && data.status === 'IN_PROGRESS' ? 'selected' : ''}>Em Progresso</option>
              <option value="DONE"        ${data && data.status === 'DONE'        ? 'selected' : ''}>Concluído</option>
            </select>
          </div>
          <div class="form-group span-2">
            <label class="form-label">Descrição / Observações</label>
            <textarea name="desc" class="form-textarea" rows="3"
              placeholder="Detalhes sobre a tarefa...">${data ? (data.desc || '') : ''}</textarea>
          </div>
        </div>
        <div class="form-actions" style="margin-top:1.5rem">
          <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn-primary">${data && data.id ? 'Salvar Alterações' : 'Criar Tarefa'}</button>
        </div>
      </form>
    `;
    document.getElementById('formTarefa').onsubmit = submitTarefa;
  }
});

function openNovaTarefa() {
  const overlay = document.getElementById('modalOverlay');
  const title   = document.getElementById('modalTitle');
  const body    = document.getElementById('modalBody');
  overlay.classList.remove('hidden');
  document.dispatchEvent(new CustomEvent('openGlobalModal', { detail: { type: 'tarefa_nova', data: null, title, body } }));
}

function editTarefa(id) {
  const tarefa  = _tarefas.find(t => t.id === id);
  if (!tarefa) return;
  const overlay = document.getElementById('modalOverlay');
  const title   = document.getElementById('modalTitle');
  const body    = document.getElementById('modalBody');
  overlay.classList.remove('hidden');
  document.dispatchEvent(new CustomEvent('openGlobalModal', { detail: { type: 'tarefa_nova', data: tarefa, title, body } }));
}

function submitTarefa(e) {
  e.preventDefault();
  const form = e.target;
  const msg  = document.getElementById('tarefaMsgForm');
  const fd   = new FormData(form);

  const payload = {
    id:     fd.get('id') || Date.now().toString(),
    title:  fd.get('title').trim(),
    desc:   fd.get('desc').trim(),
    status: fd.get('status'),
    patient: fd.get('patient')
  };

  if (!payload.title) {
    msg.className = 'form-msg error';
    msg.textContent = 'O título da tarefa é obrigatório.';
    return;
  }

  if (fd.get('id')) {
    const idx = _tarefas.findIndex(t => t.id === payload.id);
    if (idx !== -1) _tarefas[idx] = payload;
  } else {
    _tarefas.push(payload);
  }

  if (typeof registerAuditLog !== 'undefined') {
    registerAuditLog('CREATE_TASK', `Criou/Editou tarefa "${payload.title}"`);
  }

  msg.className = 'form-msg success';
  msg.textContent = 'Tarefa salva com sucesso!';
  setTimeout(() => { closeModal(); renderTarefas(); }, 700);
}

function renderTarefas() {
  const todoList     = document.getElementById('kanban-todo-list');
  const progressList = document.getElementById('kanban-progress-list');
  const doneList     = document.getElementById('kanban-done-list');

  if (!todoList || !progressList || !doneList) return;

  todoList.innerHTML = '';
  progressList.innerHTML = '';
  doneList.innerHTML = '';

  _tarefas.forEach(t => {
    const card = document.createElement('div');
    card.className = 'kanban-card';

    let actionButtons = '';
    if (t.status === 'TODO') {
      actionButtons = `
        <button class="kanban-card-btn" onclick="editTarefa('${t.id}')">Editar</button>
        <button class="kanban-card-btn" onclick="moveTask('${t.id}', 'IN_PROGRESS')" style="margin-left:auto;color:#a5b4fc">Iniciar &rarr;</button>`;
    } else if (t.status === 'IN_PROGRESS') {
      actionButtons = `
        <button class="kanban-card-btn" onclick="moveTask('${t.id}', 'TODO')">&larr; Voltar</button>
        <button class="kanban-card-btn" onclick="moveTask('${t.id}', 'DONE')" style="color:#10b981;margin-left:auto">Concluir &rarr;</button>`;
    } else if (t.status === 'DONE') {
      actionButtons = `
        <button class="kanban-card-btn" onclick="moveTask('${t.id}', 'IN_PROGRESS')">&larr; Retomar</button>
        <button class="kanban-card-btn" onclick="deleteTask('${t.id}')" style="color:#ef4444;margin-left:auto">Excluir</button>`;
    }

    const patientBadge = (t.patient && t.patient !== '-')
      ? `<span class="kanban-card-badge">${t.patient}</span>` : '';

    card.innerHTML = `
      ${patientBadge}
      <div class="kanban-card-title">${t.title}</div>
      <div class="kanban-card-desc">${t.desc || '<em style="color:var(--text-3)">Sem descrição.</em>'}</div>
      <div class="kanban-card-actions">${actionButtons}</div>
    `;

    if (t.status === 'TODO')        todoList.appendChild(card);
    else if (t.status === 'IN_PROGRESS') progressList.appendChild(card);
    else if (t.status === 'DONE')   doneList.appendChild(card);
  });
}

function moveTask(id, nextStatus) {
  const t = _tarefas.find(x => x.id === id);
  if (t) {
    t.status = nextStatus;
    if (typeof registerAuditLog !== 'undefined') {
      registerAuditLog('MOVE_TASK', `Moveu tarefa "${t.title}" para ${nextStatus}`);
    }
    renderTarefas();
  }
}

function deleteTask(id) {
  if (!confirm('Excluir esta tarefa definitivamente?')) return;
  _tarefas = _tarefas.filter(x => x.id !== id);
  renderTarefas();
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'tarefas') renderTarefas();
});
