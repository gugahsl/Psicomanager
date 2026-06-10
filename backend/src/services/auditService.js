// auditService.js - Servico de logs de auditoria e seguranca
const { query } = require('../config/database');

/**
 * Salva um log de auditoria no banco de dados.
 */
async function logAudit(userId, action, details, req = null) {
  try {
    let ip = null;
    if (req) {
      ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || req.ip || null;
      // Simplifica IPs locais do IPv6
      if (ip === '::1' || ip === '::ffff:127.0.0.1') ip = '127.0.0.1';
    }
    
    await query(
      'INSERT INTO audit_logs (user_id, action, details, ip_address) VALUES ($1, $2, $3, $4)',
      [userId || null, action, details, ip]
    );
  } catch (err) {
    console.error('[AuditService] Erro ao gravar log de auditoria:', err.message);
  }
}

module.exports = { logAudit };
