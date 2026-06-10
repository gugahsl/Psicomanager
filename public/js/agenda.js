/* agenda.js - Módulo de Agenda: Calendário Semanal Interativo com API real */
'use strict';

// Cache local sincronizado com o banco
let _agendamentos  = [];
let _psicologos    = [];
let _pacientesList = [];  // carregado da API

let agendaCurrentDate = new Date();
let agendaViewMode    = 'calendar';
let agendaLoaded      = false;

// ============================================================
// CARREGAR DADOS DO BANCO
// ============================================================
async function loadAgendaData() {
  try {
    // Carrega paralelamente: agendamentos, psicólogos, pacientes
    const [appts, psics, pats] = await Promise.all([
      AppointmentsAPI.list().catch(() => []),
      UsersAPI.listPsychologists().catch(() => []),
      PatientsAPI.list().catch(() => [])
    ]);

    _agendamentos = (appts || []).map(normalizeAppt);
    _psicologos   = psics || [];
    _pacientesList = pats || [];
    agendaLoaded  = true;

    renderAgendaList();
  } catch (err) {
    console.error('[Agenda] Erro ao carregar dados:', err.message);
  }
}

function normalizeAppt(a) {
  return {
    id:              a.id,
    patientId:       a.patient_id,
    patient:         a.patient_name || '?',
    psychologistId:  a.psychologist_id,
    psychologist:    a.psychologist_name || '?',
    dateTime:        a.date_time,
    durationMinutes: a.duration_minutes || 50,
    status:          a.status || 'PENDING',
    notes:           a.notes || null
  };
}

// ============================================================
// MODAL: ABRIR / FECHAR
// ============================================================
window.toggleAgendaBloqueio = function(checked) {
  const selectPatient = document.querySelector('select[name="patientId"]');
  const selectStatus = document.querySelector('select[name="status"]');
  if (selectPatient) {
    if (checked) {
      let opt = selectPatient.querySelector('option[value="00000000-0000-0000-0021-999999999999"]');
      if (!opt) {
        opt = document.createElement('option');
        opt.value = '00000000-0000-0000-0021-999999999999';
        opt.textContent = 'Bloqueio de Horário';
        selectPatient.appendChild(opt);
      }
      selectPatient.value = '00000000-0000-0000-0021-999999999999';
      selectPatient.disabled = true;
      if (selectStatus) {
        selectStatus.value = 'CONFIRMED';
        selectStatus.disabled = true;
      }
    } else {
      selectPatient.disabled = false;
      if (selectPatient.value === '00000000-0000-0000-0021-999999999999') {
        selectPatient.value = '';
      }
      if (selectStatus) {
        selectStatus.disabled = false;
      }
    }
  }
};

function openModal(type, data) {
  const overlay = document.getElementById('modalOverlay');
  const title   = document.getElementById('modalTitle');
  const body    = document.getElementById('modalBody');

  overlay.classList.remove('hidden');

  if (type === 'agenda') {
    title.textContent = data && data.id ? 'Editar Agendamento' : 'Novo Agendamento';
    body.innerHTML    = buildAgendaForm(data);
    document.getElementById('formAgenda').onsubmit = submitAgenda;
    if (data && data.patientId === '00000000-0000-0000-0021-999999999999') {
      toggleAgendaBloqueio(true);
    }
  } else if (type === 'paciente') {
    title.textContent = data ? 'Editar Paciente' : 'Cadastrar Paciente';
    body.innerHTML    = buildPacienteForm(data);
    document.getElementById('formPaciente').onsubmit = submitPaciente;
  } else if (type === 'anamnese') {
    title.textContent = 'Prontuário — ' + data.name;
    body.innerHTML    = '<div style="text-align:center;padding:3rem"><div class="spinner"></div></div>';
    buildAnamneseView(data).then(html => { body.innerHTML = html; });
  } else {
    const event = new CustomEvent('openGlobalModal', { detail: { type, data, title, body } });
    document.dispatchEvent(event);
  }
}

function closeModal() {
  document.getElementById('modalOverlay').classList.add('hidden');
}

document.getElementById('modalOverlay').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});

// ============================================================
// FORM: AGENDA
// ============================================================
function buildAgendaForm(data) {
  const isBlockedAppt = data && data.patientId === '00000000-0000-0000-0021-999999999999';

  const psOpts = _psicologos.map(p =>
    `<option value="${p.id}" ${data && data.psychologistId === p.id ? 'selected' : ''}>${escHtmlAgenda(p.name)}</option>`).join('');
  const patOpts = _pacientesList
    .filter(p => p.id !== '00000000-0000-0000-0021-999999999999')
    .map(p => `<option value="${p.id}" ${data && data.patientId === p.id ? 'selected' : ''}>${escHtmlAgenda(p.name)}</option>`)
    .join('') + (isBlockedAppt ? `<option value="00000000-0000-0000-0021-999999999999" selected>Bloqueio de Horário</option>` : '');

  const fmtDateLocal = dt => {
    if (!dt) return '';
    const d = new Date(dt);
    const tzOffset = d.getTimezoneOffset() * 60000;
    return (new Date(d.getTime() - tzOffset)).toISOString().slice(0, 16);
  };

  return `
    <form id="formAgenda" novalidate>
      ${data && data.id ? `<input type="hidden" name="id" value="${data.id}">` : ''}
      <div id="agendaMsgForm" class="form-msg"></div>
      <div class="form-grid cols-2">
        <div class="form-group span-2" style="display:flex;align-items:center;gap:0.55rem;background:rgba(236,72,153,0.06);border:1px solid rgba(236,72,153,0.15);padding:0.75rem 1rem;border-radius:10px;margin-bottom:0.5rem">
          <input type="checkbox" id="chkBloqueio" name="isBlocked" style="width:18px;height:18px;cursor:pointer"
                 ${isBlockedAppt ? 'checked' : ''}
                 onchange="toggleAgendaBloqueio(this.checked)">
          <label for="chkBloqueio" class="form-label" style="margin-bottom:0;cursor:pointer;font-weight:700;color:var(--pink);text-transform:none;font-size:0.85rem">Bloquear Horário (Sem paciente / Folga / Reunião)</label>
        </div>
        <div class="form-group">
          <label class="form-label">Paciente *</label>
          <select name="patientId" class="form-select" required>
            <option value="">Selecione...</option>
            ${patOpts}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Psicólogo *</label>
          <select name="psychologistId" class="form-select" required>
            <option value="">Selecione...</option>
            ${psOpts}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Data e Hora *</label>
          <input type="datetime-local" name="dateTime" class="form-input"
            value="${fmtDateLocal(data && data.dateTime)}" required>
        </div>
        <div class="form-group">
          <label class="form-label">Duração (minutos)</label>
          <input type="number" name="durationMinutes" class="form-input"
            value="${data ? data.durationMinutes : 50}" min="15" max="120" step="5">
        </div>
        <div class="form-group">
          <label class="form-label">Status</label>
          <select name="status" class="form-select">
            <option value="PENDING"   ${!data || data.status==='PENDING'   ? 'selected':''}>Pendente</option>
            <option value="CONFIRMED" ${data && data.status==='CONFIRMED'  ? 'selected':''}>Confirmado</option>
            <option value="CANCELLED" ${data && data.status==='CANCELLED'  ? 'selected':''}>Cancelado</option>
          </select>
        </div>
        <div class="form-group span-2">
          <label class="form-label">Observações / Motivo do Bloqueio</label>
          <textarea name="notes" class="form-textarea" placeholder="Notas sobre a sessão ou motivo do bloqueio...">${data && data.notes ? escHtmlAgenda(data.notes) : ''}</textarea>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn-primary" id="btnSubmitAgenda">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
          ${data && data.id ? 'Salvar alterações' : 'Agendar sessão'}
        </button>
      </div>
    </form>`;
}

async function submitAgenda(e) {
  e.preventDefault();
  const form = e.target;
  const msg  = document.getElementById('agendaMsgForm');
  const btn  = document.getElementById('btnSubmitAgenda');

  const fd = new FormData(form);
  const chkBloqueio = document.getElementById('chkBloqueio');
  const isBlocked = chkBloqueio && chkBloqueio.checked;

  const payload = {
    id:              fd.get('id'),
    patientId:       isBlocked ? '00000000-0000-0000-0021-999999999999' : fd.get('patientId'),
    psychologistId:  fd.get('psychologistId'),
    dateTime:        fd.get('dateTime'),
    durationMinutes: parseInt(fd.get('durationMinutes')) || 50,
    status:          isBlocked ? 'CONFIRMED' : fd.get('status'),
    notes:           fd.get('notes') || null
  };

  if (!payload.patientId || !payload.psychologistId || !payload.dateTime) {
    msg.className = 'form-msg error';
    msg.textContent = 'Preencha todos os campos obrigatórios (*)';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';
  msg.className = 'form-msg';

  try {
    let saved;
    if (payload.id) {
      saved = await AppointmentsAPI.update(payload.id, payload);
      const idx = _agendamentos.findIndex(a => a.id === payload.id);
      if (idx !== -1) {
        const patient     = isBlocked ? { name: 'Bloqueio de Horário' } : _pacientesList.find(p => p.id === payload.patientId);
        const psychologist = _psicologos.find(p => p.id === payload.psychologistId);
        _agendamentos[idx] = { ...normalizeAppt({ ...saved, patient_id: payload.patientId, psychologist_id: payload.psychologistId }), patient: patient?.name || '', psychologist: psychologist?.name || '' };
      }
      logAction('EDIT_APPOINTMENT', isBlocked ? 'Editou bloqueio de horário' : 'Editou agendamento');
    } else {
      saved = await AppointmentsAPI.create(payload);
      const patient     = isBlocked ? { name: 'Bloqueio de Horário' } : _pacientesList.find(p => p.id === payload.patientId);
      const psychologist = _psicologos.find(p => p.id === payload.psychologistId);
      _agendamentos.unshift({
        ...normalizeAppt({ ...saved, patient_id: payload.patientId, psychologist_id: payload.psychologistId }),
        patient:      patient?.name || 'N/A',
        psychologist: psychologist?.name || 'N/A'
      });
      logAction('CREATE_APPOINTMENT', isBlocked ? `Bloqueou horário na agenda` : `Criou agendamento para ${patient?.name || ''}`);
    }

    msg.className = 'form-msg success';
    msg.textContent = 'Agendamento salvo com sucesso!';
    setTimeout(() => { closeModal(); renderAgendaList(); }, 700);

  } catch (err) {
    msg.className = 'form-msg error';
    msg.textContent = 'Erro: ' + err.message;
    btn.disabled = false;
    btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> ${payload.id ? 'Salvar alterações' : 'Agendar sessão'}`;
  }
}

// ============================================================
// RENDER E CONTROLES DE AGENDA
// ============================================================
function injectCalendarControls() {
  const filterBar = document.querySelector('#section-agenda .filter-bar');
  if (!filterBar || document.getElementById('calendarControls')) return;

  const container = document.createElement('div');
  container.id = 'calendarControls';
  container.style.cssText = 'display:flex;gap:1rem;align-items:center;margin-left:auto';

  container.innerHTML = `
    <div class="btn-group" style="display:flex;gap:0.3rem">
      <button class="btn-secondary" onclick="navigateWeek(-1)" style="padding:0.4rem 0.6rem" title="Semana Anterior">&larr;</button>
      <button class="btn-secondary" onclick="navigateWeek(0)"  style="padding:0.4rem 0.8rem">Hoje</button>
      <button class="btn-secondary" onclick="navigateWeek(1)"  style="padding:0.4rem 0.6rem" title="Próxima Semana">&rarr;</button>
    </div>
    <span id="calendarWeekLabel" style="font-size:0.88rem;font-weight:600;color:var(--text-1)"></span>
    <select class="control-select" id="viewModeSelect" onchange="toggleViewMode(this.value)" style="margin-left:1rem">
      <option value="calendar" ${agendaViewMode === 'calendar' ? 'selected' : ''}>Calendário</option>
      <option value="list"     ${agendaViewMode === 'list'     ? 'selected' : ''}>Lista</option>
    </select>
  `;
  filterBar.appendChild(container);
}

function navigateWeek(direction) {
  if (direction === 0) {
    agendaCurrentDate = new Date();
  } else {
    agendaCurrentDate.setDate(agendaCurrentDate.getDate() + direction * 7);
  }
  renderAgendaList();
}

function toggleViewMode(mode) {
  agendaViewMode = mode;
  renderAgendaList();
}

function getStartOfWeek(d) {
  const date = new Date(d);
  const day  = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const mon  = new Date(date.setDate(diff));
  mon.setHours(0,0,0,0);
  return mon;
}

function renderAgendaList() {
  injectCalendarControls();

  const sectionAgenda = document.getElementById('section-agenda');
  let tableCard = sectionAgenda.querySelector('.table-card');
  const filter  = document.getElementById('filterStatus')?.value || '';

  const list = filter ? _agendamentos.filter(a => a.status === filter) : _agendamentos;

  const startOfWeek = getStartOfWeek(agendaCurrentDate);
  const endOfWeek   = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);

  const lbl = document.getElementById('calendarWeekLabel');
  if (lbl) {
    lbl.textContent = `${startOfWeek.toLocaleDateString('pt-BR', {day:'numeric', month:'short'})} - ${endOfWeek.toLocaleDateString('pt-BR', {day:'numeric', month:'short', year:'numeric'})}`;
  }

  if (!agendaLoaded) {
    tableCard.innerHTML = `<div style="text-align:center;padding:3rem"><div class="spinner"></div><p style="color:var(--text-2);margin-top:1rem">Carregando agenda...</p></div>`;
    return;
  }

  if (agendaViewMode === 'list') {
    // Visualização em lista
    tableCard.innerHTML = `
      <div class="table-wrapper">
        <table class="data-table" aria-label="Lista de agendamentos">
          <thead>
            <tr>
              <th>Paciente</th>
              <th>Data / Hora</th>
              <th>Duração</th>
              <th>Psicólogo</th>
              <th>Status</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody id="agendaBody"></tbody>
        </table>
      </div>`;

    const tbody = document.getElementById('agendaBody');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-row">Nenhum agendamento encontrado.</td></tr>`;
      return;
    }

    const statusMap = { CONFIRMED:'badge-confirmed', PENDING:'badge-pending', CANCELLED:'badge-cancelled' };
    const statusLbl = { CONFIRMED:'Confirmado', PENDING:'Pendente', CANCELLED:'Cancelado' };
    const fmtDt = iso => {
      const d = new Date(iso);
      return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
    };

    tbody.innerHTML = list.map(a => {
      const isBlocked = a.patientId === '00000000-0000-0000-0021-999999999999';
      const statusClass = isBlocked ? 'badge-cancelled' : (statusMap[a.status] || 'badge-pending');
      const statusLabel = isBlocked ? 'Bloqueado' : (statusLbl[a.status] || a.status);
      const patientLabel = isBlocked ? `🚫 BLOQUEADO ${a.notes ? '- ' + a.notes : ''}` : escHtmlAgenda(a.patient);

      return `
        <tr>
          <td><span class="pat-name">${patientLabel}</span></td>
          <td>${fmtDt(a.dateTime)}</td>
          <td>${a.durationMinutes} min</td>
          <td style="color:#a5b4fc;font-weight:500">${escHtmlAgenda(a.psychologist)}</td>
          <td><span class="badge ${statusClass}">${statusLabel}</span></td>
          <td>
            <div class="action-group">
              <button class="action-btn" onclick="editAgendamento('${a.id}')" title="Editar">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                Editar
              </button>
              <button class="action-btn danger" onclick="cancelarAgendamento('${a.id}')" title="Cancelar">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                Cancelar
              </button>
            </div>
          </td>
        </tr>`;
    }).join('');

  } else {
    // Visualização de Calendário Semanal
    let calendarHTML = `
      <div class="calendar-grid-container">
        <div class="calendar-header">
          <div class="calendar-day-header">Hora</div>`;

    const daysName = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    const todayStr = new Date().toDateString();

    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      const isToday = d.toDateString() === todayStr;
      calendarHTML += `
        <div class="calendar-day-header ${isToday ? 'today' : ''}">
          <div>${daysName[i]}</div>
          <div style="font-size:0.75rem;opacity:0.7">${d.getDate()}</div>
        </div>`;
    }

    calendarHTML += `</div><div class="calendar-body">`;

    for (let hour = 8; hour <= 20; hour++) {
      const hh = hour.toString().padStart(2, '0') + ':00';
      calendarHTML += `<div class="calendar-hour-row"><div class="calendar-hour-label">${hh}</div>`;

      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const cellDate = new Date(startOfWeek);
        cellDate.setDate(startOfWeek.getDate() + dayOffset);
        cellDate.setHours(hour, 0, 0, 0);

        const cellAppts = list.filter(a => {
          const apptDt = new Date(a.dateTime);
          return apptDt.getFullYear() === cellDate.getFullYear() &&
                 apptDt.getMonth()    === cellDate.getMonth()    &&
                 apptDt.getDate()     === cellDate.getDate()      &&
                 apptDt.getHours()    === hour;
        });

        const cellISO = cellDate.toISOString();
        calendarHTML += `<div class="calendar-day-cell" onclick="handleCellClick(event, '${cellISO}')">`;

        cellAppts.forEach(appt => {
          const isBlocked = appt.patientId === '00000000-0000-0000-0021-999999999999';
          const statusClass = isBlocked ? 'blocked' : appt.status.toLowerCase();
          const apptTimeStr = new Date(appt.dateTime).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
          const label = isBlocked ? `🚫 BLOQUEADO ${appt.notes ? '- ' + appt.notes : ''}` : escHtmlAgenda(appt.patient);
          calendarHTML += `
            <div class="calendar-event ${statusClass}" onclick="handleEventClick(event, '${appt.id}')" title="${escHtmlAgenda(appt.notes || 'Sem observações')}">
              <span class="evt-patient" style="${isBlocked ? 'font-style:italic;color:#cbd5e1' : ''}">${label}</span>
              <span class="evt-time">${apptTimeStr} (${appt.durationMinutes}m)</span>
            </div>`;
        });

        calendarHTML += `</div>`;
      }
      calendarHTML += `</div>`;
    }

    calendarHTML += `</div></div>`;
    tableCard.innerHTML = calendarHTML;
  }
}

// ============================================================
// INTERAÇÕES NO CALENDÁRIO
// ============================================================
function handleCellClick(e, isoString) {
  if (e.target.closest('.calendar-event')) return;
  openModal('agenda', { dateTime: isoString });
}

function handleEventClick(e, apptId) {
  e.stopPropagation();
  editAgendamento(apptId);
}

function editAgendamento(id) {
  const item = _agendamentos.find(a => a.id === id);
  if (item) openModal('agenda', item);
}

async function cancelarAgendamento(id) {
  const appt = _agendamentos.find(a => a.id === id);
  const name = appt ? appt.patient : id;
  if (!confirm(`Cancelar o agendamento de ${name}?`)) return;

  try {
    await AppointmentsAPI.cancel(id);
    const idx = _agendamentos.findIndex(a => a.id === id);
    if (idx !== -1) _agendamentos[idx].status = 'CANCELLED';
    logAction('CANCEL_APPOINTMENT', `Cancelou agendamento de ${name}`);
    renderAgendaList();
  } catch (err) {
    alert('Erro ao cancelar: ' + err.message);
  }
}

// ============================================================
// UTILIDADES
// ============================================================
function escHtmlAgenda(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function logAction(action, details) {
  if (typeof registerAuditLog !== 'undefined') {
    registerAuditLog(action, details);
  }
}

// ============================================================
// INICIALIZAÇÃO
// ============================================================
document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'agenda') {
    if (!agendaLoaded) {
      loadAgendaData();
    } else {
      renderAgendaList();
    }
  }
});
