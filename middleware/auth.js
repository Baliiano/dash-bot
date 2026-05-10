function requireAuth(req, res, next) {
  if (req.isAuthenticated() && req.user?.isAdmin) return next();
  // Para chamadas API (fetch/htmx) retorna 401; para navegação redireciona
  if (req.headers.accept?.includes('application/json') || req.path.startsWith('/api/')) {
    return res.status(401).json({ error: 'Não autorizado.' });
  }
  res.redirect('/auth/discord');
}

module.exports = { requireAuth };
