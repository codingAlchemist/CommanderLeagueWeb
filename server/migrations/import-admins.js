const fs = require('fs/promises');
const path = require('path');
const pool = require('../config/db');
const { hashLegacyPassword } = require('../config/adminPassword');

async function importAdmins() {
  const file = path.join(__dirname, '../data/admin-credentials.json');
  const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
  const admins = Array.isArray(parsed) ? parsed : [parsed];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let imported = 0;
    for (const admin of admins) {
      if (typeof admin?.username !== 'string' || !admin.username.trim() ||
          typeof admin.password !== 'string' || !admin.password) {
        throw new Error('Legacy admin credentials contain an invalid account');
      }
      const password = await hashLegacyPassword(admin.password);
      const result = await client.query(
        `INSERT INTO admins (username, password, created_at)
         SELECT $1, $2, $3 WHERE NOT EXISTS (
           SELECT 1 FROM admins WHERE lower(username) = lower($1)
         ) ON CONFLICT DO NOTHING`,
        [admin.username.trim(), password, admin.createdAt || new Date().toISOString()],
      );
      imported += result.rowCount;
    }
    await client.query('COMMIT');
    console.log(`Imported ${imported} admin account(s). Existing accounts were not changed.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

importAdmins()
  .catch((error) => {
    console.error('Admin import failed:', error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
