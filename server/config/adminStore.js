const pool = require('./db');

async function readAdmins() {
  const result = await pool.query('SELECT username, password, display_name, created_at FROM admins ORDER BY created_at');
  return result.rows.map((row) => ({
    username: row.username,
    password: row.password,
    displayName: row.display_name,
    createdAt: row.created_at.toISOString(),
  }));
}

async function createAdminRecord(admin) {
  await pool.query(
    'INSERT INTO admins (username, password, display_name, created_at) VALUES ($1, $2, $3, $4)',
    [admin.username, admin.password, admin.displayName || '', admin.createdAt],
  );
}

async function updateAdminRecord(existing, updated) {
  const result = await pool.query(
    `UPDATE admins SET username = $1, password = $2, display_name = $3
     WHERE username = $4 AND password = $5 AND display_name = $6`,
    [
      updated.username, updated.password, updated.displayName || '',
      existing.username, existing.password, existing.displayName || '',
    ],
  );
  return result.rowCount === 1;
}

async function deleteAdminRecord(admin) {
  const result = await pool.query(
    'DELETE FROM admins WHERE username = $1 AND password = $2',
    [admin.username, admin.password],
  );
  return result.rowCount === 1;
}

module.exports = { readAdmins, createAdminRecord, updateAdminRecord, deleteAdminRecord };
