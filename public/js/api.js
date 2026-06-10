/* api.js - Cliente centralizado da API do PsicoManager
 * Todas as requisições ao backend passam por aqui.
 * Inclui: auth token automático, mensagens de erro padronizadas.
 */
'use strict';

// ============================================================
// AUTENTICAÇÃO
// ============================================================
function getToken() {
  return localStorage.getItem('psico_token');
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem('psico_user') || 'null');
  } catch { return null; }
}

function logout() {
  localStorage.removeItem('psico_token');
  localStorage.removeItem('psico_user');
  window.location.href = '/login';
}

// ============================================================
// FETCH GENÉRICO COM AUTH
// NOTA: NÃO faz redirect automático em 401 — quem chama decide
// ============================================================
async function apiFetch(endpoint, options = {}) {
  const token = getToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': 'Bearer ' + token } : {}),
    ...(options.headers || {})
  };

  let response;
  try {
    response = await fetch(endpoint, { ...options, headers });
  } catch (networkErr) {
    throw new Error('Sem conexão com o servidor: ' + networkErr.message);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Resposta inválida do servidor (status ' + response.status + ')');
  }

  if (!response.ok) {
    const err = new Error(data.error || `Erro ${response.status}`);
    err.status = response.status;
    throw err;
  }

  return data.data;
}

// ============================================================
// VERIFICA AUTENTICAÇÃO (sem loop — não usa apiFetch)
// ============================================================
async function requireAuth() {
  const token = getToken();
  if (!token) {
    window.location.href = '/login';
    return false;
  }

  try {
    const res = await fetch('/api/auth/me', {
      headers: { 'Authorization': 'Bearer ' + token }
    });

    if (res.ok) {
      const data = await res.json();
      const user = data.data;
      // Salva role atualizado
      localStorage.setItem('psico_user', JSON.stringify(user));
      // Aplica restrições de UI baseadas no papel
      applyRoleUI(user.role);
      document.dispatchEvent(new CustomEvent('psico:authenticated', { detail: user }));
      return true;
    }

    if (res.status === 401) {
      localStorage.removeItem('psico_token');
      localStorage.removeItem('psico_user');
      window.location.href = '/login';
      return false;
    }

    console.warn('[Auth] /me retornou', res.status, '— entrando mesmo assim');
    return true;

  } catch (networkErr) {
    console.warn('[Auth] Sem conexão com /me — entrando offline');
    return true;
  }
}

// ============================================================
// CONTROLE DE UI POR PAPEL (RBAC Frontend)
// ============================================================
function applyRoleUI(role) {
  // Seções exclusivas de ADMIN (dados financeiros)
  const adminOnlySections  = ['financeiro', 'relatorios', 'seguranca'];
  // Seções exclusivas de PSYCHOLOGIST (prontuários clínicos)
  const psychOnlySections  = ['pacientes', 'documentos'];
  // Seções acessíveis por todos
  // const allSections = ['dashboard', 'agenda', 'lembretes', 'planos', 'convenios', 'espacos', 'tarefas'];

  if (role === 'PSYCHOLOGIST') {
    // Psicólogo NÃO vê financeiro, relatórios, segurança
    adminOnlySections.forEach(sec => {
      const navItem = document.querySelector(`[onclick*="'${sec}'"]`);
      if (navItem) navItem.style.display = 'none';
      const section = document.getElementById('section-' + sec);
      if (section) section.style.display = 'none';
    });
  } else if (role === 'ADMIN') {
    // Admin tem acesso total — não precisa esconder nada
  }

  // Atualiza nome do usuário na topbar se existir
  const user = getUser();
  if (user) {
    const nameEl = document.getElementById('topbarUserName');
    if (nameEl) nameEl.textContent = user.name || 'Usuário';
    const roleEl = document.getElementById('topbarUserRole');
    if (roleEl) {
      const roleMap = { ADMIN: 'Administrador', PSYCHOLOGIST: 'Psicólogo(a)', PATIENT: 'Paciente' };
      roleEl.textContent = roleMap[user.role] || user.role;
    }
  }
}


// ==========================================================
// TRANSAÇÕES FINANCEIRAS API
// ==========================================================
const TransactionsAPI = {
  list:   ()   => apiFetch('/api/transactions'),
  create: (data) => apiFetch('/api/transactions', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id)   => apiFetch(`/api/transactions/${id}`, { method: 'DELETE' })
};

// ==========================================================
// SALAS (ROOMS) API
// ==========================================================
const RoomsAPI = {
  list:   ()   => apiFetch('/api/rooms'),
  create: (data) => apiFetch('/api/rooms', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id)   => apiFetch(`/api/rooms/${id}`, { method: 'DELETE' })
};

// ==========================================================
// CONVÊNIOS API
// ==========================================================
const ConveniosAPI = {
  list:   ()   => apiFetch('/api/convenios'),
  create: (data) => apiFetch('/api/convenios', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id)   => apiFetch(`/api/convenios/${id}`, { method: 'DELETE' })
};

// ==========================================================
// PLANOS API
// ==========================================================
const PlansAPI = {
  list:   ()   => apiFetch('/api/plans'),
  create: (data) => apiFetch('/api/plans', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id)   => apiFetch(`/api/plans/${id}`, { method: 'DELETE' })
};

// Exports will be moved to the bottom of the file
// ==========================================================
// DOCUMENTOS API
// ==========================================================
const DocumentsAPI = {
  list:   ()   => apiFetch('/api/documents'),
  create: (data) => apiFetch('/api/documents', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id)   => apiFetch(`/api/documents/${id}`, { method: 'DELETE' })
};

// ============================================================
// API: PACIENTES
// ============================================================
const PatientsAPI = {
  async list() {
    return apiFetch('/api/patients');
  },
  async get(id) {
    return apiFetch(`/api/patients/${id}`);
  },
  async create(data) {
    return apiFetch('/api/patients', { method: 'POST', body: JSON.stringify(data) });
  },
  async update(id, data) {
    return apiFetch(`/api/patients/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  },
  async delete(id) {
    return apiFetch(`/api/patients/${id}`, { method: 'DELETE' });
  },
  async listEvolutions(patientId) {
    return apiFetch(`/api/patients/${patientId}/evolutions`);
  },
  async createEvolution(patientId, data) {
    return apiFetch(`/api/patients/${patientId}/evolutions`, {
      method: 'POST', body: JSON.stringify(data)
    });
  }
};

// ============================================================
// API: AGENDAMENTOS
// ============================================================
const AppointmentsAPI = {
  async list() {
    return apiFetch('/api/appointments');
  },
  async create(data) {
    return apiFetch('/api/appointments', { method: 'POST', body: JSON.stringify(data) });
  },
  async update(id, data) {
    return apiFetch(`/api/appointments/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  },
  async cancel(id) {
    return apiFetch(`/api/appointments/${id}`, { method: 'DELETE' });
  }
};

// ============================================================
// API: USUÁRIOS / PSICÓLOGOS
// ============================================================
const UsersAPI = {
  async listPsychologists() {
    return apiFetch('/api/users/psychologists');
  },
  async list() {
    return apiFetch('/api/users');
  }
};

// ============================================================
// MOSTRAR INFO DO USUÁRIO LOGADO NA SIDEBAR
// ============================================================
function renderLoggedUser() {
  const user = getUser();
  if (!user) return;

  const roleLabels = { ADMIN: 'Administrador', PSYCHOLOGIST: 'Psicólogo(a)', PATIENT: 'Paciente' };

  const nameEl   = document.getElementById('sidebarUserName');
  const roleEl   = document.getElementById('sidebarUserRole');
  const avatarEl = document.getElementById('sidebarAvatar');

  if (nameEl)   nameEl.textContent   = user.name || 'Usuário';
  if (roleEl)   roleEl.textContent   = roleLabels[user.role] || user.role;
  if (avatarEl) avatarEl.textContent = (user.name || 'U').charAt(0).toUpperCase();
}

// ============================================================
// BOTÃO DE LOGOUT NA SIDEBAR
// ============================================================
function addLogoutButton() {
  const footer = document.querySelector('.sidebar-footer');
  if (!footer || document.getElementById('btnLogout')) return;

  const btn = document.createElement('button');
  btn.id = 'btnLogout';
  btn.style.cssText = `
    display:flex;align-items:center;gap:0.5rem;
    width:calc(100% - 2rem);margin:0.5rem 1rem 0.75rem;
    background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.2);
    border-radius:8px;padding:0.55rem 0.8rem;
    color:#fca5a5;font-family:'Outfit',sans-serif;
    font-size:0.78rem;font-weight:500;cursor:pointer;
    transition:background 0.2s;
  `;
  btn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
      <polyline points="16 17 21 12 16 7"/>
      <line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
    Sair do sistema
  `;
  btn.onmouseenter = () => btn.style.background = 'rgba(239,68,68,0.15)';
  btn.onmouseleave = () => btn.style.background = 'rgba(239,68,68,0.08)';
  btn.onclick = () => { if (confirm('Deseja sair do sistema?')) logout(); };
  footer.appendChild(btn);
}

// ============================================================
// ENVIAR LEMBRETE COMPARTILHADO (ZAP + EMAIL)
// ============================================================
async function sendReminderTrigger(reminder) {
  if (!reminder) {
    alert('Lembrete inválido.');
    return;
  }

  try {
    // 1. Enviar aviso por E-mail no backend via Nodemailer
    await apiFetch(`/api/reminders/${reminder.id}/send`, { method: 'POST' });

    // 2. Disparar link de WhatsApp Web com mensagem pré-preenchida
    const cleanPhone = reminder.patient_phone ? reminder.patient_phone.replace(/\D/g, '') : '';
    let formattedPhone = cleanPhone;
    if (cleanPhone.length === 11 || cleanPhone.length === 10) {
      formattedPhone = '55' + cleanPhone; // DDI do Brasil + DDD + Telefone
    }

    const text = encodeURIComponent(reminder.message || `Olá! Lembramos da sua consulta com ${reminder.psychologist_name} agendada.`);
    const waUrl = `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${text}`;
    
    // Abre a aba do WhatsApp
    window.open(waUrl, '_blank');

    alert('Sucesso! Lembrete por E-mail disparado e janela do WhatsApp aberta para envio!');
  } catch (err) {
    alert('Erro ao enviar lembrete: ' + err.message);
  }
}

// ============================================================
// EXPORTS (Definidos no final para evitar ReferenceError)
// ============================================================
if (typeof AuthAPI !== 'undefined') window.AuthAPI = AuthAPI;
window.UsersAPI = UsersAPI;
window.PatientsAPI = PatientsAPI;
window.AppointmentsAPI = AppointmentsAPI;
window.TransactionsAPI = TransactionsAPI;
window.RoomsAPI = RoomsAPI;
window.ConveniosAPI = ConveniosAPI;
window.PlansAPI = PlansAPI;
window.DocumentsAPI = DocumentsAPI;
window.apiFetch = apiFetch;
window.sendReminderTrigger = sendReminderTrigger;

// ============================================================
// INICIALIZAÇÃO — Roda quando o DOM carrega
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
  const ok = await requireAuth();
  if (!ok) return;

  renderLoggedUser();
  addLogoutButton();

  // Avisa outros módulos que o usuário está autenticado e pode carregar dados
  document.dispatchEvent(new CustomEvent('psico:authenticated'));
});
