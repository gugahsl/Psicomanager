/* dashboard.js - Logica principal do Dashboard (Vanilla JS) */

'use strict';

// -------------------------------------------------------
// CONFIGURACAO
// -------------------------------------------------------
const API_BASE = '';   // Mesmo servidor (Express serve o frontend)
const TOKEN_KEY = 'psico_token';

// -------------------------------------------------------
// DADOS MOCK - fallback quando a API nao responde
// (uteis para demonstracao sem banco conectado)
// -------------------------------------------------------
const MOCK = {
  summary: {
    totalRevenue: 28450.00,
    totalSessions: 186,
    activeProfessionals: 6,
    pendingBookings: 12
  },
  revenueTrend: [
    { label: 'Jan', value: 5200  },
    { label: 'Fev', value: 6100  },
    { label: 'Mar', value: 5800  },
    { label: 'Abr', value: 7400  },
    { label: 'Mai', value: 6900  },
    { label: 'Jun', value: 8350  }
  ],
  workload: [
    { name: 'Dra. Ana Silva',   sessions: 54, percentage: 90 },
    { name: 'Dr. Marcos Souza', sessions: 42, percentage: 70 },
    { name: 'Dra. Patricia Lima', sessions: 38, percentage: 63 },
    { name: 'Dra. Camila Costa', sessions: 28, percentage: 46 },
    { name: 'Dr. Roberto Alves', sessions: 24, percentage: 40 }
  ],
  recentAppointments: [
    { patient: 'Mariana Oliveira', date: 'Amanha 14:00', doctor: 'Dra. Ana Silva',    status: 'CONFIRMED' },
    { patient: 'Bruno Henrique',   date: 'Amanha 15:30', doctor: 'Dr. Marcos Souza',  status: 'CONFIRMED' },
    { patient: 'Carla Mendonca',   date: 'Amanha 17:00', doctor: 'Dra. Patricia Lima', status: 'PENDING' },
    { patient: 'Douglas Santos',   date: 'Sex 09:00',    doctor: 'Dra. Camila Costa', status: 'CONFIRMED' },
    { patient: 'Eduarda Gomes',    date: 'Sex 10:30',    doctor: 'Dra. Ana Silva',    status: 'CANCELLED' }
  ]
};

// -------------------------------------------------------
// NAVEGACAO POR SECOES
// -------------------------------------------------------
function showSection(name, linkEl) {
  // Esconde todas as secoes
  document.querySelectorAll('.section').forEach(s => {
    s.classList.remove('active');
    s.classList.add('hidden');
  });
  // Remove active dos links
  document.querySelectorAll('.nav-item').forEach(l => l.classList.remove('active'));

  // Mostra a secao alvo
  const target = document.getElementById('section-' + name);
  if (target) {
    target.classList.remove('hidden');
    target.classList.add('active');
  }

  // Ativa o link clicado
  if (linkEl) linkEl.classList.add('active');

  // Atualiza titulo da topbar
  const titles = {
    dashboard: 'Dashboard',
    agenda: 'Agenda (Calendário)',
    pacientes: 'Pacientes & Prontuário',
    lembretes: 'Lembretes (D-1)',
    documentos: 'Documentos & Modelos',
    financeiro: 'Fluxo de Caixa',
    planos: 'Planos de Clientes',
    convenios: 'Convênios & Repasse',
    espacos: 'Salas & Recursos',
    tarefas: 'Tarefas (Kanban)',
    relatorios: 'Relatórios & Dashboard',
    seguranca: 'Segurança & Logs'
  };
  document.getElementById('topbarTitle').textContent = titles[name] || 'PsicoManager';

  // Fecha sidebar em mobile
  document.getElementById('sidebar').classList.remove('open');

  // Notifica os modulos de secao
  document.dispatchEvent(new CustomEvent('sectionChanged', { detail: name }));
}


// -------------------------------------------------------
// TOGGLE SIDEBAR MOBILE
// -------------------------------------------------------
function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// -------------------------------------------------------
// FORMATADORES
// -------------------------------------------------------
function formatBRL(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function statusInfo(status) {
  const map = {
    CONFIRMED: { label: 'Confirmada', cls: 'badge-confirmed' },
    PENDING:   { label: 'Pendente',   cls: 'badge-pending' },
    CANCELLED: { label: 'Cancelada',  cls: 'badge-cancelled' }
  };
  return map[status] || { label: status, cls: 'badge-pending' };
}

// -------------------------------------------------------
// RENDERIZACAO DOS KPIs
// -------------------------------------------------------
function renderKPIs(summary) {
  document.getElementById('kpiRevenue')       .textContent = formatBRL(summary.totalRevenue);
  document.getElementById('kpiSessions')      .textContent = summary.totalSessions;
  document.getElementById('kpiProfessionals') .textContent = summary.activeProfessionals;
  document.getElementById('kpiPending')       .textContent = summary.pendingBookings;
}

// -------------------------------------------------------
// GRAFICO DE RECEITAS (SVG nativo, sem bibliotecas)
// -------------------------------------------------------
function renderRevenueChart(trend) {
  const svg = document.getElementById('revenueChart');
  svg.innerHTML = ''; // limpa

  const W = 560, H = 200;
  const PL = 55, PR = 20, PT = 20, PB = 38;
  const cW = W - PL - PR;
  const cH = H - PT - PB;

  const values = trend.map(d => d.value);
  const maxVal = Math.max(...values, 1) * 1.18;

  // Grade e labels Y
  const svgNS = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(svgNS, 'defs');
  defs.innerHTML = `
    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#10b981" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#10b981" stop-opacity="0"/>
    </linearGradient>`;
  svg.appendChild(defs);

  [0, 0.25, 0.5, 0.75, 1].forEach(p => {
    const y = PT + p * cH;
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', PL); line.setAttribute('y1', y);
    line.setAttribute('x2', W - PR); line.setAttribute('y2', y);
    line.setAttribute('class', 'svg-grid-line');
    svg.appendChild(line);

    const val = Math.round(maxVal * (1 - p) / 1000);
    const txt = document.createElementNS(svgNS, 'text');
    txt.setAttribute('x', PL - 6);
    txt.setAttribute('y', y + 4);
    txt.setAttribute('text-anchor', 'end');
    txt.setAttribute('class', 'svg-label');
    txt.textContent = val + 'k';
    svg.appendChild(txt);
  });

  // Pontos
  const pts = trend.map((d, i) => {
    const x = PL + (i / (trend.length - 1 || 1)) * cW;
    const y = PT + cH - (d.value / maxVal) * cH;
    return { x, y, label: d.label, value: d.value };
  });

  // Area
  if (pts.length > 1) {
    const areaD = pts.reduce((s, p, i) => i === 0 ? `M ${p.x} ${p.y}` : `${s} L ${p.x} ${p.y}`, '')
      + ` L ${pts[pts.length-1].x} ${PT + cH} L ${pts[0].x} ${PT + cH} Z`;
    const area = document.createElementNS(svgNS, 'path');
    area.setAttribute('d', areaD);
    area.setAttribute('fill', 'url(#areaGrad)');
    area.setAttribute('class', 'svg-area');
    svg.appendChild(area);
  }

  // Linha
  if (pts.length > 1) {
    const lineD = pts.reduce((s, p, i) => i === 0 ? `M ${p.x} ${p.y}` : `${s} L ${p.x} ${p.y}`, '');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', lineD);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#10b981');
    path.setAttribute('stroke-width', '3');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('class', 'svg-line');
    svg.appendChild(path);
  }

  // Pontos e labels
  pts.forEach((p, i) => {
    const delay = `${0.3 + i * 0.12}s`;

    // Valor acima
    const valTxt = document.createElementNS(svgNS, 'text');
    valTxt.setAttribute('x', p.x);
    valTxt.setAttribute('y', p.y - 12);
    valTxt.setAttribute('class', 'svg-val-label svg-dot');
    valTxt.style.animationDelay = delay;
    valTxt.textContent = 'R$' + (p.value / 1000).toFixed(1) + 'k';
    svg.appendChild(valTxt);

    // Circulo
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', p.x);
    circle.setAttribute('cy', p.y);
    circle.setAttribute('r', '5');
    circle.setAttribute('fill', '#0e1525');
    circle.setAttribute('stroke', '#10b981');
    circle.setAttribute('stroke-width', '2.5');
    circle.setAttribute('class', 'svg-dot');
    circle.style.animationDelay = delay;
    svg.appendChild(circle);

    // Label X
    const lbl = document.createElementNS(svgNS, 'text');
    lbl.setAttribute('x', p.x);
    lbl.setAttribute('y', PT + cH + 22);
    lbl.setAttribute('class', 'svg-label');
    lbl.textContent = p.label;
    svg.appendChild(lbl);
  });
}

// -------------------------------------------------------
// BARRAS POR PSICOLOGO
// -------------------------------------------------------
function renderWorkload(workload) {
  const container = document.getElementById('workloadChart');
  container.innerHTML = '';

  workload.forEach(w => {
    const pct = w.percentage || Math.round((w.sessions / (workload[0].sessions || 1)) * 100);
    const row = document.createElement('div');
    row.className = 'bar-row';
    row.setAttribute('role', 'listitem');
    row.innerHTML = `
      <div class="bar-meta">
        <span class="bar-name" title="${w.name}">${w.name}</span>
        <span class="bar-count">${w.sessions} sessoes</span>
      </div>
      <div class="bar-track" aria-label="${w.name}: ${pct}%">
        <div class="bar-fill" style="--target-w: ${pct}%"></div>
      </div>`;
    container.appendChild(row);
  });
}

// -------------------------------------------------------
// TABELA DE AGENDAMENTOS
// -------------------------------------------------------
function renderTable(appointments) {
  const tbody = document.getElementById('appointmentsBody');
  tbody.innerHTML = '';

  if (!appointments || appointments.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-2);padding:2rem">Nenhuma sessao agendada para os proximos 7 dias.</td></tr>`;
    return;
  }

  appointments.forEach(a => {
    const { label, cls } = statusInfo(a.status);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><span class="pat-name">${a.patient}</span></td>
      <td>${a.date}</td>
      <td style="color:#a5b4fc;font-weight:500">${a.doctor}</td>
      <td><span class="badge ${cls}">${label}</span></td>`;
    tbody.appendChild(tr);
  });
}

// -------------------------------------------------------
// CARREGAMENTO PRINCIPAL
// -------------------------------------------------------
async function loadDashboard() {
  // Mostrar loading
  document.getElementById('loadingState').classList.remove('hidden');
  document.getElementById('errorState').classList.add('hidden');
  document.getElementById('dashContent').classList.add('hidden');

  // Animar botao de refresh
  const icon = document.getElementById('refreshIcon');
  icon.classList.add('spin-anim');

  try {
    // Usa apiFetch do api.js (inclui token JWT automaticamente)
    const data = await apiFetch('/api/reports/dashboard');
    render(data);
  } catch (e) {
    console.warn('[Dashboard] Erro na API - usando dados de demonstracao:', e.message);
    // Fallback para MOCK se a API falhar
    render(MOCK);
  } finally {
    icon.classList.remove('spin-anim');
  }
}

function render(data) {
  document.getElementById('loadingState').classList.add('hidden');
  document.getElementById('errorState').classList.add('hidden');
  document.getElementById('dashContent').classList.remove('hidden');

  renderKPIs(data.summary);
  renderRevenueChart(data.revenueTrend);
  renderWorkload(data.workload);
  renderTable(data.recentAppointments);
}

// -------------------------------------------------------
// INICIALIZACAO
// -------------------------------------------------------
// NOTA: NAO usar DOMContentLoaded aqui pois api.js ja gerencia a inicializacao.
// O dashboard e carregado pelo evento sectionChanged ou diretamente.
window._dashboardReady = false;

function initDashboard() {
  if (window._dashboardReady) return;
  window._dashboardReady = true;

  // Fecha sidebar ao clicar fora (mobile)
  document.getElementById('main-content').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
  });

  // Carrega dashboard inicial
  loadDashboard();
}

// Inicializa quando a secao do dashboard for exibida
document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'dashboard') loadDashboard();
});

// Inicializa apos o api.js confirmar autenticacao
document.addEventListener('psico:authenticated', function() {
  initDashboard();
});

// Fallback: se o evento nao disparar, inicializa diretamente
document.addEventListener('DOMContentLoaded', function() {
  // Aguarda 300ms para api.js terminar requireAuth
  setTimeout(() => {
    if (!window._dashboardReady) initDashboard();
  }, 300);
});
