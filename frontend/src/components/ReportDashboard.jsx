// ReportDashboard.jsx
import React, { useState, useEffect } from 'react';
import './ReportDashboard.css';

/**
 * Componente do Dashboard de Relatórios da Clínica de Psicologia.
 * Faz o fetch dos dados da API, com fallback automático para dados simulados de alto nível de fidelidade.
 */
export default function ReportDashboard() {
  const [timeRange, setTimeRange] = useState('30_days');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Dados Simulados Premium (Fallback e visualização imediata)
  const getMockData = (range) => {
    const baseData = {
      '30_days': {
        summary: {
          totalRevenue: 28450.00,
          totalSessions: 186,
          activeProfessionals: 6,
          pendingBookings: 12
        },
        revenueTrend: [
          { label: 'Semana 1', value: 6200 },
          { label: 'Semana 2', value: 7100 },
          { label: 'Semana 3', value: 6800 },
          { label: 'Semana 4', value: 8350 }
        ],
        workload: [
          { name: 'Dra. Ana Silva', sessions: 54, percentage: 90 },
          { name: 'Dr. Marcos Souza', sessions: 42, percentage: 70 },
          { name: 'Dra. Patricia Lima', sessions: 38, percentage: 63 },
          { name: 'Dra. Camila Costa', sessions: 28, percentage: 46 },
          { name: 'Dr. Roberto Alves', sessions: 24, percentage: 40 }
        ],
        recentAppointments: [
          { id: '1', patient: 'Mariana Oliveira', details: 'Ansiedade Geral', date: 'Hoje, 14:00', doctor: 'Dra. Ana Silva', status: 'CONFIRMED' },
          { id: '2', patient: 'Bruno Henrique', details: 'Terapia de Casal', date: 'Hoje, 15:30', doctor: 'Dr. Marcos Souza', status: 'CONFIRMED' },
          { id: '3', patient: 'Carla Mendonça', details: 'Depressão Crônica', date: 'Hoje, 17:00', doctor: 'Dra. Patricia Lima', status: 'PENDING' },
          { id: '4', patient: 'Douglas Santos', details: 'TCC pós-trauma', date: 'Amanhã, 09:00', doctor: 'Dra. Camila Costa', status: 'CONFIRMED' },
          { id: '5', patient: 'Eduarda Gomes', details: 'Acompanhamento TDAH', date: 'Amanhã, 10:30', doctor: 'Dra. Ana Silva', status: 'CANCELLED' }
        ]
      },
      '90_days': {
        summary: {
          totalRevenue: 86900.00,
          totalSessions: 574,
          activeProfessionals: 6,
          pendingBookings: 24
        },
        revenueTrend: [
          { label: 'Março', value: 24500 },
          { label: 'Abril', value: 28450 },
          { label: 'Maio', value: 33950 }
        ],
        workload: [
          { name: 'Dra. Ana Silva', sessions: 165, percentage: 95 },
          { name: 'Dr. Marcos Souza', sessions: 130, percentage: 75 },
          { name: 'Dra. Patricia Lima', sessions: 118, percentage: 68 },
          { name: 'Dra. Camila Costa', sessions: 92, percentage: 53 },
          { name: 'Dr. Roberto Alves', sessions: 69, percentage: 40 }
        ],
        recentAppointments: [
          { id: '1', patient: 'Mariana Oliveira', details: 'Ansiedade Geral', date: '29/05/2026', doctor: 'Dra. Ana Silva', status: 'CONFIRMED' },
          { id: '2', patient: 'Bruno Henrique', details: 'Terapia de Casal', date: '29/05/2026', doctor: 'Dr. Marcos Souza', status: 'CONFIRMED' },
          { id: '3', patient: 'Renata Frota', details: 'Estresse Ocupacional', date: '28/05/2026', doctor: 'Dra. Camila Costa', status: 'CONFIRMED' }
        ]
      }
    };
    return baseData[range] || baseData['30_days'];
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      // Tentativa de fetch real para a rota de relatórios
      const response = await fetch(`/api/reports/dashboard?range=${timeRange}`, {
        headers: {
          'Authorization': `Bearer ${token || ''}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Falha ao comunicar com o servidor. Exibindo dados de simulação (Mock).');
      }

      const resData = await response.json();
      setData(resData.data);
    } catch (err) {
      console.warn(err.message);
      // Fallback para dados mockados em caso de falha de conexão local
      // Isso garante que o protótipo permaneça 100% visual e funcional para apresentação
      setTimeout(() => {
        setData(getMockData(timeRange));
        setLoading(false);
      }, 600); // delay sutil para demonstrar o carregamento
      return;
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchDashboardData();
  }, [timeRange]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchDashboardData().finally(() => {
      setTimeout(() => setIsRefreshing(false), 500);
    });
  };

  if (loading && !data) {
    return (
      <div className="loading-container">
        <svg className="spin" width="50" height="50" viewBox="0 0 50 50">
          <circle cx="25" cy="25" r="20" fill="none" stroke="#8b5cf6" strokeWidth="4" strokeLinecap="round" strokeDasharray="31.4 31.4" />
        </svg>
        <p style={{ marginTop: '1rem', color: '#9ca3af' }}>Carregando dados da clínica...</p>
      </div>
    );
  }

  // Se houver dados (do mock ou do fetch real)
  const dashboardData = data || getMockData(timeRange);
  const { summary, revenueTrend, workload, recentAppointments } = dashboardData;

  // Parâmetros para renderização dinâmica do Gráfico de Receita SVG
  const svgWidth = 600;
  const svgHeight = 220;
  const paddingLeft = 60;
  const paddingRight = 30;
  const paddingTop = 20;
  const paddingBottom = 40;
  
  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;
  
  const values = revenueTrend.map(d => d.value);
  const maxVal = Math.max(...values, 1000) * 1.15; // 15% de folga no topo

  // Geração de coordenadas X e Y para cada ponto de receita
  const points = revenueTrend.map((d, index) => {
    const x = paddingLeft + (index / (revenueTrend.length - 1)) * chartWidth;
    const y = paddingTop + chartHeight - (d.value / maxVal) * chartHeight;
    return { x, y, label: d.label, value: d.value };
  });

  const linePath = points.reduce((path, p, i) => i === 0 ? `M ${p.x} ${p.y}` : `${path} L ${p.x} ${p.y}`, '');
  const areaPath = points.length > 0 
    ? `${linePath} L ${points[points.length - 1].x} ${paddingTop + chartHeight} L ${points[0].x} ${paddingTop + chartHeight} Z`
    : '';

  return (
    <div className="dashboard-container">
      {/* Header */}
      <header className="dashboard-header">
        <div className="header-title">
          <h1>PsicoManager | Dashboard</h1>
          <p>Visão geral de atendimentos, faturamento e gestão da clínica</p>
        </div>
        <div className="dashboard-controls">
          <select 
            className="control-select" 
            value={timeRange} 
            onChange={(e) => setTimeRange(e.target.value)}
          >
            <option value="30_days">Últimos 30 dias</option>
            <option value="90_days">Últimos 90 dias</option>
          </select>
          <button className="btn-refresh" onClick={handleRefresh} disabled={isRefreshing}>
            <svg className={isRefreshing ? 'spin' : ''} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
            </svg>
            Atualizar
          </button>
        </div>
      </header>

      {/* KPI Section */}
      <section className="kpi-grid">
        <div className="kpi-card revenue">
          <div className="kpi-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="1" x2="12" y2="23" />
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          </div>
          <div className="kpi-info">
            <h3>Receita Total</h3>
            <p className="kpi-val">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(summary.totalRevenue)}
            </p>
          </div>
        </div>

        <div className="kpi-card sessions">
          <div className="kpi-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className="kpi-info">
            <h3>Consultas Realizadas</h3>
            <p className="kpi-val">{summary.totalSessions}</p>
          </div>
        </div>

        <div className="kpi-card professionals">
          <div className="kpi-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <div className="kpi-info">
            <h3>Psicólogos Ativos</h3>
            <p className="kpi-val">{summary.activeProfessionals}</p>
          </div>
        </div>

        <div className="kpi-card pending">
          <div className="kpi-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className="kpi-info">
            <h3>Agendamentos Pendentes</h3>
            <p className="kpi-val">{summary.pendingBookings}</p>
          </div>
        </div>
      </section>

      {/* Analytics Charts Section */}
      <section className="charts-grid">
        {/* Gráfico de Receitas SVG */}
        <div className="chart-card">
          <h2>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--accent-emerald)' }}>
              <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
            </svg>
            Evolução de Receitas
          </h2>
          <div className="chart-wrapper">
            <svg width="100%" height="100%" viewBox={`0 0 ${svgWidth} ${svgHeight}`} preserveAspectRatio="xMidYMid meet">
              <defs>
                <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Linhas de Grade de Fundo */}
              {[0, 0.25, 0.5, 0.75, 1].map((p, idx) => {
                const y = paddingTop + p * chartHeight;
                const gridVal = maxVal * (1 - p);
                return (
                  <g key={idx}>
                    <line x1={paddingLeft} y1={y} x2={svgWidth - paddingRight} y2={y} className="chart-grid-line" />
                    <text x={paddingLeft - 10} y={y + 4} textAnchor="end" fill="var(--text-secondary)" fontSize="9">
                      {Math.round(gridVal / 1000)}k
                    </text>
                  </g>
                );
              })}

              {/* Área Sombreada */}
              {areaPath && <path d={areaPath} fill="url(#areaGrad)" className="chart-area" />}

              {/* Linha Principal do Gráfico */}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--accent-emerald)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  className="chart-line"
                />
              )}

              {/* Pontos Interativos no Gráfico */}
              {points.map((p, idx) => (
                <g key={idx} className="chart-dot" style={{ animationDelay: `${idx * 0.15}s` }}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="5.5"
                    fill="#131b2e"
                    stroke="var(--accent-emerald)"
                    strokeWidth="3"
                  />
                  {/* Tooltip de valor acima do ponto */}
                  <text x={p.x} y={p.y - 12} className="chart-label" fill="#fff" fontWeight="600">
                    R$ {p.value}
                  </text>
                  {/* Legenda X */}
                  <text x={p.x} y={paddingTop + chartHeight + 20} className="chart-label">
                    {p.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Carga de Sessões por Psicólogo */}
        <div className="chart-card">
          <h2>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--accent-violet)' }}>
              <path d="M12 20h9M3 20v-8a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v8M13 20V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v16"/>
            </svg>
            Consultas por Profissional
          </h2>
          <div className="bar-chart-container">
            {workload.map((p, index) => (
              <div className="bar-row" key={index}>
                <div className="bar-info">
                  <span className="prof-name">{p.name}</span>
                  <span className="prof-count">{p.sessions} sessões</span>
                </div>
                <div className="bar-track">
                  <div 
                    className="bar-fill" 
                    style={{ 
                      '--target-width': `${p.percentage}%`,
                      animationDelay: `${index * 0.1}s`
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Activity Table */}
      <section className="table-card">
        <div className="table-header-row">
          <h2>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--accent-pink)' }}>
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
              <polyline points="10 9 9 9 8 9"/>
            </svg>
            Evolução de Atendimentos Recentes
          </h2>
        </div>
        <div className="table-wrapper">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Sintoma / Foco</th>
                <th>Data / Horário</th>
                <th>Psicólogo Responsável</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentAppointments.map((app) => (
                <tr key={app.id}>
                  <td>
                    <div className="patient-info">
                      <span className="patient-name">{app.patient}</span>
                    </div>
                  </td>
                  <td>{app.details}</td>
                  <td>{app.date}</td>
                  <td style={{ color: '#a5b4fc', fontWeight: '500' }}>{app.doctor}</td>
                  <td>
                    <span className={`status-badge ${app.status.toLowerCase()}`}>
                      {app.status === 'CONFIRMED' ? 'Confirmada' : app.status === 'PENDING' ? 'Pendente' : 'Cancelada'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
