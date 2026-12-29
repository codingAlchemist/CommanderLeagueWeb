const bcrypt = require('bcryptjs');

function isValidNewPassword(password) {
  return typeof password === 'string' &&
    password.trim().length >= 8 &&
    Buffer.byteLength(password, 'utf8') <= 72;
}

async function verifyPassword(password, storedPassword) {
  if (typeof password !== 'string' || typeof storedPassword !== 'string') return false;
  if (/^\$2[aby]\$\d\d\$/.test(storedPassword)) {
    if (Buffer.byteLength(password, 'utf8') > 72) return false;
    return bcrypt.compare(password, storedPassword);
  }
  return password === storedPassword;
}

async function hashPassword(password) {
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Admin passwords must not exceed 72 UTF-8 bytes');
  }
  return bcrypt.hash(password, 12);
}

async function hashLegacyPassword(password) {
  return /^\$2[aby]\$\d\d\$/.test(password) ? password : hashPassword(password);
}

module.exports = { isValidNewPassword, verifyPassword, hashPassword, hashLegacyPassword };
