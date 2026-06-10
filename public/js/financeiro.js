/* financeiro.js - Modulo Financeiro: Gestao de caixa, Pix e lancamentos */
'use strict';

let _transacoes = [];
let _isLoadingFin = false;

// Função para buscar do banco
async function loadFinanceiro() {
  _isLoadingFin = true;
  renderFinanceiro();
  try {
    const data = await TransactionsAPI.list();
    _transacoes = data || [];
  } catch (err) {
    console.error('Erro ao buscar transações:', err);
  } finally {
    _isLoadingFin = false;
    renderFinanceiro();
  }
}

// Listener global do modal
document.addEventListener('openGlobalModal', function(e) {
  const { type, data, title, body } = e.detail;

  if (type === 'receita') {
    title.textContent = 'Nova Receita / Pagamento PIX';
    body.innerHTML = `
      <form id="formFinanceiro" novalidate>
        <input type="hidden" name="type" value="INCOME">
        <div id="finMsgForm" class="form-msg"></div>
        <div class="form-grid cols-2">
          <div class="form-group span-2">
            <label class="form-label">Descrição da Receita *</label>
            <input type="text" name="description" class="form-input" placeholder="Ex: Sessão - Mariana Oliveira" required>
          </div>
          <div class="form-group">
            <label class="form-label">Valor (R$) *</label>
            <input type="number" name="amount" class="form-input" placeholder="180.00" step="0.01" required>
          </div>
          <div class="form-group">
            <label class="form-label">Forma de Pagamento</label>
            <select name="method" id="paymentMethod" class="form-select" onchange="togglePixSim()">
              <option value="PIX">Pix (Simular QR Code)</option>
              <option value="CREDIT">Cartão de Crédito</option>
              <option value="CASH">Dinheiro / Depósito</option>
            </select>
          </div>
          <div class="form-group span-2" id="pixSimBlock">
            <div style="background:rgba(16,185,129,0.06);border:1px solid rgba(16,185,129,0.2);padding:1rem;border-radius:10px;text-align:center">
              <p style="font-size:0.75rem;color:#34d399;margin-bottom:0.5rem">Pix Copia e Cola Gerado</p>
              <code style="font-size:0.7rem;color:var(--text-2);word-break:break-all">00020101021126580014br.gov.bcb.pix0136psicomanager-pix-key-random-12352040000</code>
            </div>
          </div>
        </div>
        <div class="form-actions" style="margin-top:1.5rem">
          <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn-primary" id="btnSubmitFin">Registrar Receita</button>
        </div>
      </form>
    `;
    document.getElementById('formFinanceiro').onsubmit = submitFinanceiro;
  } else if (type === 'despesa') {
    title.textContent = 'Nova Despesa';
    body.innerHTML = `
      <form id="formFinanceiro" novalidate>
        <input type="hidden" name="type" value="EXPENSE">
        <div id="finMsgForm" class="form-msg"></div>
        <div class="form-grid cols-2">
          <div class="form-group span-2">
            <label class="form-label">Descrição da Despesa *</label>
            <input type="text" name="description" class="form-input" placeholder="Ex: Conta de Luz / Aluguel" required>
          </div>
          <div class="form-group">
            <label class="form-label">Valor (R$) *</label>
            <input type="number" name="amount" class="form-input" placeholder="120.00" step="0.01" required>
          </div>
          <div class="form-group">
            <label class="form-label">Categoria</label>
            <select name="category" class="form-select">
              <option value="ALUGUEL">Aluguel / Infraestrutura</option>
              <option value="IMPOSTOS">Impostos / Contabilidade</option>
              <option value="MARKETING">Marketing / Sistemas</option>
              <option value="OUTROS">Outros Operacionais</option>
            </select>
          </div>
        </div>
        <div class="form-actions" style="margin-top:1.5rem">
          <button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn-primary" id="btnSubmitFin">Registrar Despesa</button>
        </div>
      </form>
    `;
    document.getElementById('formFinanceiro').onsubmit = submitFinanceiro;
  }
});

function togglePixSim() {
  const method = document.getElementById('paymentMethod').value;
  const block = document.getElementById('pixSimBlock');
  if (method === 'PIX') {
    block.style.display = 'block';
  } else {
    block.style.display = 'none';
  }
}

async function submitFinanceiro(e) {
  e.preventDefault();
  const form = e.target;
  const msg = document.getElementById('finMsgForm');
  const btn = document.getElementById('btnSubmitFin');
  const fd = new FormData(form);

  const payload = {
    date: new Date().toISOString(),
    description: fd.get('description').trim(),
    type: fd.get('type'),
    amount: parseFloat(fd.get('amount')) || 0,
    paymentMethod: fd.get('method') || 'OUTRO',
    category: fd.get('category') || null
  };

  if (!payload.description || payload.amount <= 0) {
    msg.className = 'form-msg error';
    msg.textContent = 'Descrição válida e valor maior que zero são obrigatórios.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    const saved = await TransactionsAPI.create(payload);
    _transacoes.unshift(saved);
    
    if (typeof registerAuditLog !== 'undefined') {
      registerAuditLog('FINANCIAL_TRANSACTION', `Registrou ${payload.type === 'INCOME' ? 'Receita' : 'Despesa'} de R$ ${payload.amount.toFixed(2)} - ${payload.description}`);
    }

    msg.className = 'form-msg success';
    msg.textContent = 'Lançamento financeiro registrado com sucesso!';
    setTimeout(() => { closeModal(); renderFinanceiro(); }, 800);
  } catch (err) {
    msg.className = 'form-msg error';
    msg.textContent = 'Erro ao salvar: ' + err.message;
    btn.disabled = false;
    btn.textContent = payload.type === 'INCOME' ? 'Registrar Receita' : 'Registrar Despesa';
  }
}

// Inclusao automatica a partir de agendamentos confirmados
async function registerAutomaticTransaction(patientName, amount) {
  try {
    const payload = {
      date: new Date().toISOString(),
      description: `Sessão Confirmada - ${patientName} (Pix Automático)`,
      type: 'INCOME',
      amount: parseFloat(amount),
      paymentMethod: 'PIX',
      category: 'Sessão'
    };
    await TransactionsAPI.create(payload);
    loadFinanceiro(); // Recarrega do banco
  } catch (err) {
    console.error('Erro ao registrar transacao automatica:', err);
  }
}

function renderFinanceiro() {
  const tbody = document.getElementById('financeiroBody');
  if (!tbody) return;

  if (_isLoadingFin) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row"><div class="spinner"></div></td></tr>`;
    return;
  }

  let totalIncome = 0;
  let totalExpense = 0;

  _transacoes.forEach(t => {
    // Garantir que amount seja número (pode vir como string do DB)
    const val = parseFloat(t.amount);
    if (t.type === 'INCOME') {
      totalIncome += val;
    } else {
      totalExpense += val;
    }
  });

  const balance = totalIncome - totalExpense;

  const formatBRL = (v) => 'R$ ' + parseFloat(v).toFixed(2).replace('.', ',');

  document.getElementById('finTotalIncome').textContent = formatBRL(totalIncome);
  document.getElementById('finTotalExpense').textContent = formatBRL(totalExpense);
  document.getElementById('finBalance').textContent = formatBRL(balance);

  if (_transacoes.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">Nenhum lançamento registrado.</td></tr>`;
    return;
  }

  tbody.innerHTML = _transacoes.map(t => {
    const isInc = t.type === 'INCOME';
    const typeBadge = isInc ? `<span class="badge badge-income">Receita</span>` : `<span class="badge badge-expense">Despesa</span>`;
    const amountColor = isInc ? '#10b981' : '#ef4444';
    const amountPrefix = isInc ? '+' : '-';
    const val = parseFloat(t.amount);
    
    return `
      <tr>
        <td>${new Date(t.date).toLocaleDateString('pt-BR')}</td>
        <td><span class="pat-name">${t.description}</span></td>
        <td>${typeBadge}</td>
        <td style="color:${amountColor};font-weight:700">${amountPrefix} R$ ${val.toFixed(2)}</td>
        <td>${t.category || t.payment_method || '-'}</td>
        <td>
          <button class="action-btn danger" onclick="deleteTransaction('${t.id}')">Excluir</button>
        </td>
      </tr>
    `;
  }).join('');
}

async function deleteTransaction(id) {
  if (!confirm('Excluir este lançamento financeiro?')) return;
  
  try {
    await TransactionsAPI.delete(id);
    const t = _transacoes.find(x => x.id === id);
    _transacoes = _transacoes.filter(x => x.id !== id);
    if (t && typeof registerAuditLog !== 'undefined') {
      registerAuditLog('FINANCIAL_TRANSACTION_DELETE', `Excluiu lançamento: ${t.description}`);
    }
    renderFinanceiro();
  } catch (err) {
    alert('Erro ao excluir transação: ' + err.message);
  }
}

document.addEventListener('sectionChanged', function(e) {
  if (e.detail === 'financeiro') loadFinanceiro();
});
