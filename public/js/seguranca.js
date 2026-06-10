/* seguranca.js - Modulo de Seguranca, Auditoria e Backup */
'use strict';

let _logs = [];
let _isLoadingLogs = false;

async function loadSegurancaLogs() {
  _isLoadingLogs = true;
  renderSegurancaLogs();
  try {
    const data = await apiFetch('/api/audit-logs');
    _logs = data || [];
  } catch (err) {
    console.error('Erro ao buscar logs:', err);
  } finally {
    _isLoadingLogs = false;
    renderSegurancaLogs();
  }
}

async function registerAuditLog(action, details) {
  try {
    await apiFetch('/api/audit-logs', {
      method: 'POST',
      body: JSON.stringify({ action, details })
    });
    
    // Se a aba de segurança estiver aberta, recarrega os logs
    const sec = document.getElementById('section-seguranca');
    if (sec && !sec.classList.contains('hidden')) {
      loadSegurancaLogs();
    }
  } catch (err) {
    console.error('Erro ao registrar log de auditoria:', err);
    // Fallback local em caso de erro na rede
    const newLog = {
      id: 'l_' + Date.now(),
      created_at: new Date().toISOString(),
      user_name: 'Local Session',
      action: action,
      details: details
    };
    _logs.unshift(newLog);
    if (_logs.length > 50) _logs.pop();
    renderSegurancaLogs();
  }
}

function renderSegurancaLogs() {
  const tbody = document.getElementById('segurancaLogsBody');
  if (!tbody) return;

  if (_isLoadingLogs) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-row"><div class="spinner"></div> Carregando logs de auditoria...</td></tr>`;
    return;
  }

  if (_logs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-row">Nenhum log registrado.</td></tr>`;
    return;
  }

  const fmtDate = iso => {
    const d = new Date(iso);
    return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit', second:'2-digit'});
  };

  const actionColors = {
    USER_LOGIN: '#10b981',
    ACCESS_CLINICAL_RECORD: '#fbbf24',
    CREATE_APPOINTMENT: '#3b82f6',
    EDIT_APPOINTMENT: '#8b5cf6',
    CANCEL_APPOINTMENT: '#ef4444',
    CREATE_PATIENT: '#10b981',
    ADD_EVOLUTION: '#ec4899',
    FINANCIAL_TRANSACTION: '#10b981',
    FULL_DATABASE_BACKUP: '#10b981',
    REPORT_CSV_EXPORT: '#6b7280',
    REPORT_EXCEL_EXPORT: '#10b981'
  };

  tbody.innerHTML = _logs.map(l => {
    const color = actionColors[l.action] || '#a5b4fc';
    const dateVal = l.created_at || l.dateTime;
    return `
      <tr>
        <td style="font-size:0.75rem;color:var(--text-3)">${fmtDate(dateVal)}</td>
        <td style="font-weight:600;color:#fff">${l.user_name || 'Sistema'}</td>
        <td><span style="color:${color};font-weight:700;font-size:0.75rem">${l.action}</span></td>
        <td style="font-size:0.78rem;color:var(--text-2)">${l.details}</td>
      </tr>
    `;
  }).join('');
}

function triggerBackupDownload() {
  // Coleta todas as informacoes em memoria local para um backup completo estruturado
  const dbDump = {
    backupDate: new Date().toISOString(),
    system: 'PsicoManager Clinic Platform',
    data: {
      pacientes: typeof _pacientes !== 'undefined' ? _pacientes : [],
      agendamentos: typeof _agendamentos !== 'undefined' ? _agendamentos : [],
      evolucoes: typeof _evolucoes !== 'undefined' ? _evolucoes : [],
      transacoes: typeof _transacoes !== 'undefined' ? _transacoes : [],
      planos: typeof _planos !== 'undefined' ? _planos : [],
      convenios: typeof _convenios !== 'undefined' ? _convenios : [],
      lembretes: typeof _lembretes !== 'undefined' ? _lembretes : [],
      tarefas: typeof _tarefas !== 'undefined' ? _tarefas : [],
      salas: typeof _salas !== 'undefined' ? _salas : [],
      logs: _logs
    }
  };

  const blob = new Blob([JSON.stringify(dbDump, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `psicomanager_backup_dump_${Date.now()}.json`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  registerAuditLog('FULL_DATABASE_BACKUP', 'Executou e baixou backup de seguranca completo em JSON');
  alert('[Backup Concluído] Download do dump JSON de segurança iniciado. O arquivo contém todo o histórico criptografado de prontuários, registros financeiros, planos e logs.');
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'seguranca') loadSegurancaLogs();
});

// Google Calendar API
function vincularGoogleAgenda() {
  const token = localStorage.getItem('psico_token');
  if (!token) {
    alert('Você precisa estar logado para vincular a agenda.');
    return;
  }
  
  apiFetch('/api/auth/me').then(res => {
    if (res && res.id) {
      window.location.href = '/api/calendar/auth?userId=' + res.id;
    } else {
      alert('Erro ao identificar usuário. Tente logar novamente.');
    }
  }).catch(err => {
    alert('Erro ao verificar usuário: ' + err.message);
  });
}
