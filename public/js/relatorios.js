/* relatorios.js - Modulo de Relatorios e Dashboards Avancados */
'use strict';

function renderReportsDashboard() {
  renderReportsBillingChart();
  renderPendentesClinicalRecords();
}

function renderReportsBillingChart() {
  const svg = document.getElementById('reportsBillingChart');
  if (!svg) return;

  svg.innerHTML = '';

  const trend = [
    { label: 'Jan', value: 12000 },
    { label: 'Fev', value: 14500 },
    { label: 'Mar', value: 13900 },
    { label: 'Abr', value: 18400 },
    { label: 'Mai', value: 21200 },
    { label: 'Jun', value: 28450 }
  ];

  const W = 560, H = 200;
  const PL = 55, PR = 20, PT = 20, PB = 38;
  const cW = W - PL - PR;
  const cH = H - PT - PB;

  const values = trend.map(d => d.value);
  const maxVal = Math.max(...values, 1) * 1.18;

  const svgNS = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(svgNS, 'defs');
  defs.innerHTML = `
    <linearGradient id="repAreaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0"/>
    </linearGradient>`;
  svg.appendChild(defs);

  // Linhas guia do grafico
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

  const pts = trend.map((d, i) => {
    const x = PL + (i / (trend.length - 1 || 1)) * cW;
    const y = PT + cH - (d.value / maxVal) * cH;
    return { x, y, label: d.label, value: d.value };
  });

  // Desenhar preenchimento de area
  if (pts.length > 1) {
    const areaD = pts.reduce((s, p, i) => i === 0 ? `M ${p.x} ${p.y}` : `${s} L ${p.x} ${p.y}`, '')
      + ` L ${pts[pts.length-1].x} ${PT + cH} L ${pts[0].x} ${PT + cH} Z`;
    const area = document.createElementNS(svgNS, 'path');
    area.setAttribute('d', areaD);
    area.setAttribute('fill', 'url(#repAreaGrad)');
    area.setAttribute('class', 'svg-area');
    svg.appendChild(area);
  }

  // Desenhar linha
  if (pts.length > 1) {
    const lineD = pts.reduce((s, p, i) => i === 0 ? `M ${p.x} ${p.y}` : `${s} L ${p.x} ${p.y}`, '');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', lineD);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#8b5cf6');
    path.setAttribute('stroke-width', '3');
    path.setAttribute('class', 'svg-line');
    svg.appendChild(path);
  }

  // Pontos
  pts.forEach((p, i) => {
    const valTxt = document.createElementNS(svgNS, 'text');
    valTxt.setAttribute('x', p.x);
    valTxt.setAttribute('y', p.y - 10);
    valTxt.setAttribute('class', 'svg-val-label');
    valTxt.textContent = 'R$' + (p.value / 1000).toFixed(1) + 'k';
    svg.appendChild(valTxt);

    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', p.x);
    circle.setAttribute('cy', p.y);
    circle.setAttribute('r', '4');
    circle.setAttribute('fill', '#0e1525');
    circle.setAttribute('stroke', '#8b5cf6');
    circle.setAttribute('stroke-width', '2');
    svg.appendChild(circle);

    const lbl = document.createElementNS(svgNS, 'text');
    lbl.setAttribute('x', p.x);
    lbl.setAttribute('y', PT + cH + 20);
    lbl.setAttribute('class', 'svg-label');
    lbl.textContent = p.label;
    svg.appendChild(lbl);
  });
}

async function renderPendentesClinicalRecords() {
  const tbody = document.getElementById('relatoriosPendentesBody');
  if (!tbody) return;

  try {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-row"><div class="spinner"></div> Carregando pendências...</td></tr>`;
    const data = await apiFetch('/api/reports/pending-evolutions');
    const pendentes = data || [];

    if (pendentes.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="empty-row" style="color:#10b981">Tudo em dia! Todos os prontuários das sessões foram evoluídos.</td></tr>`;
      return;
    }

    tbody.innerHTML = pendentes.map(p => {
      const dateVal = p.date_time || p.dateTime;
      const dateFormatted = dateVal 
        ? new Date(dateVal).toLocaleDateString('pt-BR') + ' ' + new Date(dateVal).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}) 
        : 'N/A';
      return `
        <tr>
          <td>${dateFormatted}</td>
          <td style="color:#a5b4fc">${p.psychologist_name}</td>
          <td><span class="pat-name">${p.patient_name}</span></td>
          <td>
            <button class="action-btn" onclick="goToProntuario('${p.patient_id}')">Registrar Evolução</button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error('Erro ao buscar prontuários pendentes:', err);
    tbody.innerHTML = `<tr><td colspan="4" class="empty-row" style="color:#ef4444">Erro ao carregar prontuários pendentes.</td></tr>`;
  }
}

function goToProntuario(patientId) {
  // Navega visualmente para a aba de pacientes e abre o modal do prontuario do paciente correspondente
  showSection('pacientes', document.getElementById('nav-pacientes'));
  setTimeout(() => {
    if (typeof viewAnamnese === 'function') {
      viewAnamnese(patientId);
    }
  }, 300);
}

function exportReportsCSV() {
  // Gera um CSV com indicadores financeiros e operacionais para download
  let csv = 'Relatorio de Gestao Clinica - PsicoManager\n';
  csv += 'Data de Geracao:;' + new Date().toLocaleString('pt-BR') + '\n\n';
  
  csv += 'INDICADORES FINANCEIROS\n';
  csv += 'Mes;Faturamento bruto;Despesas;Saldo Liquido\n';
  csv += 'Janeiro;R$ 12000,00;R$ 3400,00;R$ 8600,00\n';
  csv += 'Fevereiro;R$ 14500,00;R$ 4100,00;R$ 10400,00\n';
  csv += 'Marco;R$ 13900,00;R$ 4200,00;R$ 9700,00\n';
  csv += 'Abril;R$ 18400,00;R$ 5100,00;R$ 13300,00\n';
  csv += 'Maio;R$ 21200,00;R$ 5600,00;R$ 15600,00\n';
  csv += 'Junho;R$ 28450,00;R$ 6800,00;R$ 21650,00\n\n';

  csv += 'INDICADORES CLINICOS\n';
  csv += 'Profissional;Sessoes Realizadas;Evolucoes Pendentes\n';
  csv += 'Dra. Ana Silva;54;0\n';
  csv += 'Dr. Marcos Souza;42;1\n';
  csv += 'Dra. Patricia Lima;38;0\n';
  
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `relatorios_psicomanager_${Date.now()}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  if (typeof registerAuditLog !== 'undefined') {
    registerAuditLog('REPORT_CSV_EXPORT', 'Exportou relatorios gerenciais consolidado em CSV');
  }
}

function exportReportsExcel() {
  const token = localStorage.getItem('psico_token');
  if (!token) {
    alert('Você precisa estar logado para exportar relatórios.');
    return;
  }

  const btn = document.querySelector('[onclick="exportReportsExcel()"]');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Gerando...';
  }

  fetch('/api/reports/export-excel', {
    headers: { 'Authorization': 'Bearer ' + token }
  })
  .then(res => {
    if (!res.ok) throw new Error('Erro do servidor ao gerar planilha.');
    return res.blob();
  })
  .then(blob => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `relatorios_psicomanager_${Date.now()}.xlsx`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (typeof registerAuditLog !== 'undefined') {
      registerAuditLog('REPORT_EXCEL_EXPORT', 'Exportou planilha gerencial completa do Excel (.xlsx)');
    }
  })
  .catch(err => {
    alert('Erro ao exportar planilha Excel: ' + err.message);
  })
  .finally(() => {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Exportar Excel (XLSX)';
    }
  });
}

function exportReportsPDF() {
  document.body.classList.add('printing-report');
  window.print();
  setTimeout(() => {
    document.body.classList.remove('printing-report');
  }, 1000);

  if (typeof registerAuditLog !== 'undefined') {
    registerAuditLog('REPORT_PDF_EXPORT', 'Exportou relatório gerencial em PDF');
  }
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'relatorios') renderReportsDashboard();
});
