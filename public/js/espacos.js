/* espacos.js - Modulo de Gestao de Espacos e Salas */
'use strict';

let _salas = [];
let _isLoadingSalas = false;

// Mock de reservas baseado nos agendamentos (ainda que as salas venham do BD, 
// a lógica visual de "reservas" amarra salas com agendamentos).
let _reservas = [];

async function loadEspacos() {
  _isLoadingSalas = true;
  renderEspacos();
  try {
    const data = await RoomsAPI.list();
    _salas = data || [];
  } catch (err) {
    console.error('Erro ao buscar salas:', err);
  } finally {
    _isLoadingSalas = false;
    renderEspacos();
  }
}

document.addEventListener('openGlobalModal', function(e) {
  const { type, data, title, body } = e.detail;

  if (type === 'sala') {
    title.textContent = 'Cadastrar Nova Sala';
    body.innerHTML = `
      <form id="formSala" novalidate>
        <div id="salaMsgForm" class="form-msg"></div>
        <div class="form-grid cols-2">
          <div class="form-group span-2">
            <label class="form-label">Identificação / Nome da Sala *</label>
            <input type="text" name="name" class="form-input" placeholder="Ex: Sala 4 - Terapia de Casal" required>
          </div>
          <div class="form-group span-2">
            <label class="form-label">Cor de Identificação</label>
            <input type="color" name="color" class="form-input" style="height:40px;padding:2px" value="#8b5cf6">
          </div>
        </div>
        <div class="form-actions" style="margin-top:1.5rem">
          <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn-primary" id="btnSubmitSala">Criar Sala</button>
        </div>
      </form>
    `;
    document.getElementById('formSala').onsubmit = submitSala;
  }
});

async function submitSala(e) {
  e.preventDefault();
  const form = e.target;
  const msg = document.getElementById('salaMsgForm');
  const btn = document.getElementById('btnSubmitSala');
  const fd = new FormData(form);

  const payload = {
    name: fd.get('name').trim(),
    color: fd.get('color'),
    description: 'Sala adicionada via sistema',
    capacity: 2
  };

  if (!payload.name) {
    msg.className = 'form-msg error';
    msg.textContent = 'Nome da sala é obrigatório.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    const saved = await RoomsAPI.create(payload);
    _salas.push(saved);
    
    if (typeof registerAuditLog !== 'undefined') {
      registerAuditLog('CREATE_ROOM', `Cadastrou a sala fisica "${payload.name}"`);
    }

    msg.className = 'form-msg success';
    msg.textContent = 'Sala física cadastrada com sucesso!';
    setTimeout(() => { closeModal(); renderEspacos(); }, 800);
  } catch (err) {
    msg.className = 'form-msg error';
    msg.textContent = 'Erro ao salvar sala: ' + err.message;
    btn.disabled = false;
    btn.textContent = 'Criar Sala';
  }
}

function renderEspacos() {
  const slist = document.getElementById('salasGridList');
  const tbody = document.getElementById('salasReservasBody');

  if (slist) {
    if (_isLoadingSalas) {
      slist.innerHTML = `<div class="spinner"></div>`;
    } else {
      slist.innerHTML = _salas.map(s => `
        <div style="background:var(--surface-2);border:1px solid var(--border);border-left:4px solid ${s.color};border-radius:var(--radius-sm);padding:0.75rem;display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:0.85rem;font-weight:600;color:#fff">${s.name}</span>
          <button class="action-btn danger" onclick="deleteSala('${s.id}')" style="padding:0.2rem 0.4rem;font-size:0.7rem">Excluir</button>
        </div>
      `).join('');
    }
  }

  if (!tbody) return;

  // Atualiza automaticamente as reservas com base em agendamentos ativos que tenham profissional/paciente
  syncReservationsWithAppointments();

  if (_reservas.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">Nenhuma reserva agendada.</td></tr>`;
    return;
  }

  const fmtDate = iso => {
    const d = new Date(iso);
    return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
  };

  tbody.innerHTML = _reservas.map(r => `
    <tr>
      <td><span style="font-weight:600;color:#fff">${r.roomName}</span></td>
      <td style="color:#a5b4fc">${r.psychologist}</td>
      <td>${r.patient}</td>
      <td>${fmtDate(r.start)}</td>
      <td>${fmtDate(r.end)}</td>
      <td>
        <button class="action-btn danger" onclick="deleteReserva('${r.id}')">Excluir</button>
      </td>
    </tr>
  `).join('');
}

function syncReservationsWithAppointments() {
  // Sincroniza consultas com reservas de salas
  if (typeof _agendamentos !== 'undefined' && _salas.length > 0) {
    _reservas = [];
    _agendamentos.forEach((a, index) => {
      if (a.status === 'CANCELLED') return;
      // Distribui as consultas entre as salas disponiveis para demonstracao
      const room = _salas[index % _salas.length] || _salas[0];
      if (!room) return;

      const start = new Date(a.dateTime);
      const end = new Date(start.getTime() + a.durationMinutes * 60000);

      _reservas.push({
        id: 'r_auto_' + a.id,
        roomId: room.id,
        roomName: room.name,
        psychologist: a.psychologistName || a.psychologist,
        patient: a.patientName || a.patient,
        start: start.toISOString(),
        end: end.toISOString()
      });
    });
  }
}

async function deleteSala(id) {
  if (!confirm('Deseja excluir esta sala? TODAS as reservas associadas ficarão sem sala.')) return;
  try {
    await RoomsAPI.delete(id);
    _salas = _salas.filter(x => x.id !== id);
    renderEspacos();
  } catch (err) {
    alert('Erro ao excluir sala: ' + err.message);
  }
}

function deleteReserva(id) {
  if (!confirm('Remover esta reserva de sala? (Não exclui o agendamento original)')) return;
  _reservas = _reservas.filter(x => x.id !== id);
  renderEspacos();
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'espacos') loadEspacos();
});
