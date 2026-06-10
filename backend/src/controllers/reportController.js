// reportController.js - Dados do Dashboard para o frontend
const db = require('../config/database');
const { cacheGet, cacheSet } = db;

class ReportController {
  async getDashboard(req, res) {
    try {
      // KPIs: receita, sessoes, psicologos ativos, pendentes
      const kpiSql = `
        SELECT
          (SELECT COALESCE(SUM(amount), 0)
             FROM transactions
            WHERE type = 'INCOME'
              AND date >= date_trunc('month', NOW())) AS total_revenue,

          (SELECT COUNT(*)
             FROM appointments
            WHERE status = 'CONFIRMED'
              AND date_time >= date_trunc('month', NOW())) AS sessions_this_month,

          (SELECT COUNT(DISTINCT id)
             FROM users
            WHERE role = 'PSYCHOLOGIST' AND active = true) AS active_psychologists,

          (SELECT COUNT(*)
             FROM appointments
            WHERE status = 'PENDING') AS pending_bookings
      `;
      // Tendencia de receita: ultimos 6 meses
      const trendSql = `
        SELECT
          TO_CHAR(date_trunc('month', date), 'Mon/YY') AS label,
          SUM(amount)::float                           AS value
        FROM transactions
        WHERE type = 'INCOME'
          AND date >= NOW() - INTERVAL '6 months'
        GROUP BY date_trunc('month', date)
        ORDER BY date_trunc('month', date)
      `;

      // Carga de trabalho por psicologo (ultimos 30 dias)
      const workloadSql = `
        SELECT
          u.name    AS name,
          COUNT(a.id)::int AS sessions
        FROM appointments a
        JOIN users u ON a.psychologist_id = u.id
        WHERE a.status = 'CONFIRMED'
          AND a.date_time >= NOW() - INTERVAL '30 days'
        GROUP BY u.name
        ORDER BY sessions DESC
        LIMIT 8
      `;

      // Agendamentos proximos 7 dias
      const recentSql = `
        SELECT
          a.id,
          p.name  AS patient,
          TO_CHAR(a.date_time AT TIME ZONE 'America/Sao_Paulo', 'DD/MM HH24:MI') AS date,
          u.name  AS doctor,
          a.status
        FROM appointments a
        JOIN patients p ON a.patient_id      = p.id
        JOIN users    u ON a.psychologist_id = u.id
        WHERE a.date_time BETWEEN NOW() AND NOW() + INTERVAL '7 days'
          AND a.status != 'CANCELLED'
        ORDER BY a.date_time
        LIMIT 10
      `;

      // Cache de 60 segundos para nao sobrecarregar o banco
      const CACHE_KEY = 'dashboard_data';
      const cached = cacheGet(CACHE_KEY);
      if (cached) return res.status(200).json({ success: true, data: cached, cached: true });

      // Executar todas as consultas em paralelo para maximizar velocidade
      const [kpiRes, trendRes, workloadRes, recentRes] = await Promise.all([
        db.query(kpiSql, []),
        db.query(trendSql, []),
        db.query(workloadSql, []),
        db.query(recentSql, [])
      ]);

      const kpi = kpiRes.rows[0] || {};
      const trend = trendRes.rows;
      const workload = workloadRes.rows;
      const recent = recentRes.rows;

      const maxSessions = workload[0]?.sessions || 1;
      const workloadNormalized = workload.map(w => ({
        ...w,
        percentage: Math.round((w.sessions / maxSessions) * 100)
      }));


      const responseData = {
        summary: {
          totalRevenue:        parseFloat(kpi.total_revenue)       || 0,
          totalSessions:       parseInt(kpi.sessions_this_month)   || 0,
          activeProfessionals: parseInt(kpi.active_psychologists)  || 0,
          pendingBookings:     parseInt(kpi.pending_bookings)      || 0
        },
        revenueTrend:       trend.length > 0 ? trend : [
          { label: 'Jan', value: 0 }, { label: 'Fev', value: 0 },
          { label: 'Mar', value: 0 }, { label: 'Abr', value: 0 },
          { label: 'Mai', value: 0 }, { label: 'Jun', value: 0 }
        ],
        workload:           workloadNormalized,
        recentAppointments: recent
      };

      cacheSet(CACHE_KEY, responseData, 60000); // cache 60 segundos

      return res.status(200).json({ success: true, data: responseData });
    } catch (e) {
      console.error('[ReportController]', e.message);
      return res.status(500).json({ success: false, error: 'Erro ao carregar dados do dashboard: ' + e.message });
    }
  }

  async getPendingEvolutions(req, res) {
    try {
      const sql = `
        SELECT a.id, a.date_time, a.patient_id, p.name as patient_name, u.name as psychologist_name, a.psychologist_id
        FROM appointments a
        JOIN patients p ON a.patient_id = p.id
        JOIN users u ON a.psychologist_id = u.id
        WHERE a.status = 'CONFIRMED'
          AND a.date_time < NOW()
          AND NOT EXISTS (
            SELECT 1 FROM clinical_evolutions ce
            WHERE ce.patient_id = a.patient_id
              AND ce.session_date::date = a.date_time::date
          )
        ORDER BY a.date_time DESC
      `;
      const result = await db.query(sql, []);
      return res.json({ success: true, data: result.rows });
    } catch (err) {
      console.error('[ReportController] pending evolutions error:', err.message);
      return res.status(500).json({ success: false, error: 'Erro ao buscar prontuários pendentes.' });
    }
  }

  async exportExcel(req, res) {
    try {
      // 1. Buscar dados do banco
      const transactionsRes = await db.query('SELECT date::date as "Data", description as "Descrição", type as "Tipo", amount::float as "Valor (R$)", payment_method as "Método", category as "Categoria" FROM transactions ORDER BY date DESC', []);
      
      const pendingRes = await db.query(`
        SELECT a.date_time as "Data/Hora", u.name as "Psicólogo", p.name as "Paciente"
        FROM appointments a
        JOIN patients p ON a.patient_id = p.id
        JOIN users u ON a.psychologist_id = u.id
        WHERE a.status = 'CONFIRMED'
          AND a.date_time < NOW()
          AND NOT EXISTS (
            SELECT 1 FROM clinical_evolutions ce
            WHERE ce.patient_id = a.patient_id
              AND ce.session_date::date = a.date_time::date
          )
        ORDER BY a.date_time DESC
      `, []);

      const plansRes = await db.query(`
        SELECT p.name as "Paciente", pp.name as "Nome do Pacote", pp.total_sessions as "Sessões Totais", pp.used_sessions as "Sessões Utilizadas",
               (pp.total_sessions - pp.used_sessions) as "Saldo Restante", pp.price::float as "Valor (R$)", pp.discount_percent::float as "Desconto (%)", pp.status as "Status"
        FROM patient_plans pp
        JOIN patients p ON pp.patient_id = p.id
        ORDER BY pp.created_at DESC
      `, []);

      // 2. Criar workbook
      const XLSX = require('xlsx');
      const wb = XLSX.utils.book_new();

      // Aba 1: Fluxo de Caixa
      const wsTrans = XLSX.utils.json_to_sheet(transactionsRes.rows);
      XLSX.utils.book_append_sheet(wb, wsTrans, 'Fluxo de Caixa');

      // Aba 2: Evoluções Pendentes
      const wsPending = XLSX.utils.json_to_sheet(pendingRes.rows);
      XLSX.utils.book_append_sheet(wb, wsPending, 'Evoluções Pendentes');

      // Aba 3: Pacotes de Clientes
      const wsPlans = XLSX.utils.json_to_sheet(plansRes.rows);
      XLSX.utils.book_append_sheet(wb, wsPlans, 'Pacotes de Clientes');

      // 3. Gerar buffer e enviar
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="Relatorio_PsicoManager_' + Date.now() + '.xlsx"');
      return res.send(buf);

    } catch (err) {
      console.error('[ReportController] Export excel error:', err.message);
      return res.status(500).json({ success: false, error: 'Erro ao gerar relatório em Excel.' });
    }
  }
}

module.exports = new ReportController();
