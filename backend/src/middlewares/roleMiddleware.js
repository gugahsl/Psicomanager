// roleMiddleware.js - RBAC: restringe acesso por perfil de usuario
function roleMiddleware(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Usuario nao autenticado.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Acesso negado. Perfis permitidos: ${allowedRoles.join(', ')}.`
      });
    }
    return next();
  };
}

module.exports = roleMiddleware;
