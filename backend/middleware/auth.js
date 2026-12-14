const jwt = require('jsonwebtoken');
const env = require('../config/env');

const revokedTokens = new Set();

function revokeToken(token) {
  if (token) revokedTokens.add(token);
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.query && typeof req.query.token === 'string') {
    return req.query.token.trim();
  }
  return null;
}

function signToken(payload) {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token || revokedTokens.has(token)) {
    return next();
  }
  try {
    req.user = jwt.verify(token, env.jwtSecret);
    req.token = token;
  } catch {
    // Invalid or expired optional token is treated as anonymous
  }
  return next();
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token || revokedTokens.has(token)) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    req.user = jwt.verify(token, env.jwtSecret);
    req.token = token;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireStudent(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.role !== 'student') {
      return res.status(403).json({ error: 'Student access required' });
    }
    return next();
  });
}

function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    return next();
  });
}

module.exports = {
  signToken,
  revokeToken,
  optionalAuth,
  requireAuth,
  requireStudent,
  requireAdmin,
};
