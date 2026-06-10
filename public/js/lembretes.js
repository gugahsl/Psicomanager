/* lembretes.js - Modulo de Lembretes Automáticos D-1 */
'use strict';

let _lembretes = [];
let _isLoadingLembretes = false;

async function loadLembretes() {
  _isLoadingLembretes = true;
  renderLembretes();
  try {
    const data = await apiFetch('/api/reminders');
    _lembretes = data || [];
  } catch (err) {
    console.error('Erro ao buscar lembretes:', err);
  } finally {
    _isLoadingLembretes = false;
    renderLembretes();
  }
}

async function triggerReminderCron() {
  const btn = document.querySelector('[onclick="triggerReminderCron()"]');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Enviando...';
  }
  try {
    const res = await apiFetch('/api/reminders/trigger-cron', { method: 'POST' });
    alert(res.message || 'Cron executado com sucesso!');
    await loadLembretes();
  } catch (err) {
    alert('Erro ao executar cron de lembretes: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Simular Disparo Cron';
    }
  }
}

function renderLembretes() {
  const tbody = document.getElementById('lembretesBody');
  if (!tbody) return;

  if (_isLoadingLembretes) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-row"><div class="spinner"></div> Carregando lembretes de consultas...</td></tr>`;
    return;
  }

  const search = (document.getElementById('searchReminder')?.value || '').toLowerCase();
  const list = search
    ? _lembretes.filter(r => (r.patient_name || r.patient || '').toLowerCase().includes(search))
    : _lembretes;

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-row">${search ? 'Nenhum paciente encontrado para a pesquisa.' : 'Nenhum paciente com consulta agendada.'}</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(r => {
    const statusLabel = r.status === 'SENT' ? 'Enviado' : (r.status === 'FAILED' ? 'Falhou' : 'Pendente');
    const statusBadge = r.status === 'SENT' ? 'badge-confirmed' : (r.status === 'FAILED' ? 'badge-cancelled' : 'badge-pending');
    
    const sessionTime = r.date_time || r.dateTime;
    const dateFormatted = sessionTime 
      ? new Date(sessionTime).toLocaleDateString('pt-BR') + ' ' + new Date(sessionTime).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}) 
      : 'N/A';

    return `
      <tr>
        <td><span class="pat-name">${r.patient_name || r.patient || 'Paciente'}</span></td>
        <td><strong style="color:#a5b4fc;font-weight:500">${r.psychologist_name || 'N/A'}</strong></td>
        <td>${dateFormatted}</td>
        <td><strong style="color:var(--violet)">${r.type}</strong></td>
        <td style="font-size:0.75rem;max-width:350px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${r.message || r.text}">
          ${r.message || r.text}
        </td>
        <td><span class="badge ${statusBadge}">${statusLabel}</span></td>
        <td>
          <div class="action-group">
            ${r.status === 'PENDING' ? `
              <button class="action-btn" onclick="sendReminderManually('${r.id}')" style="border-color:var(--emerald);color:#34d399">Enviar (Zap + E-mail)</button>
            ` : `
              <button class="action-btn" onclick="sendReminderManually('${r.id}')">Reenviar (Zap + E-mail)</button>
            `}
            <button class="action-btn danger" onclick="deleteReminder('${r.id}')">Excluir</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function sendReminderManually(id) {
  const r = _lembretes.find(x => x.id === id);
  if (!r) {
    alert('Lembrete não encontrado.');
    return;
  }

  try {
    await sendReminderTrigger(r);
    await loadLembretes();
  } catch (err) {
    alert('Erro ao enviar lembrete: ' + err.message);
  }
}

async function deleteReminder(id) {
  if (!confirm('Remover lembrete da fila?')) return;
  try {
    await apiFetch(`/api/reminders/${id}`, { method: 'DELETE' });
    await loadLembretes();
  } catch (err) {
    alert('Erro ao excluir lembrete: ' + err.message);
  }
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'lembretes') loadLembretes();
});
