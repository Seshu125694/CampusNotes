const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function sanitizeText(value, maxLength = 2000) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLength);
}

function isValidEmail(email) {
  return EMAIL_RE.test(String(email || '').trim());
}

function validatePasswordStrength(password) {
  const str = String(password || '');
  if (str.length < 8) {
    return 'Password must be at least 8 characters long';
  }
  if (!/[a-z]/.test(str) || !/[A-Z]/.test(str) || !/[0-9]/.test(str)) {
    return 'Password must include uppercase, lowercase, and at least one number';
  }
  return null;
}

module.exports = {
  sanitizeText,
  isValidEmail,
  validatePasswordStrength,
};
