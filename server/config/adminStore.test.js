const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('./db');
const { readAdmins, updateAdminRecord } = require('./adminStore');

test('reads the persisted admin display name', async (t) => {
  t.mock.method(pool, 'query', async (sql) => {
    assert.match(sql, /\bdisplay_name\b/);
    return {
      rows: [{
        username: 'admin@example.test',
        password: 'stored-hash',
        display_name: 'Admin Name',
        created_at: new Date('2024-01-01T00:00:00.000Z'),
      }],
    };
  });

  const admins = await readAdmins();
  assert.equal(admins[0].displayName, 'Admin Name');
});

test('account updates bind the new and expected existing values', async (t) => {
  t.mock.method(pool, 'query', async (sql, values) => {
    assert.match(sql, /SET username = \$1, password = \$2, display_name = \$3/);
    assert.match(sql, /WHERE username = \$4 AND password = \$5 AND display_name = \$6/);
    assert.deepEqual(values, [
      'new@example.test', 'new-hash', 'New Name',
      'old@example.test', 'old-hash', 'Old Name',
    ]);
    return { rowCount: 0 };
  });

  const updated = await updateAdminRecord(
    { username: 'old@example.test', password: 'old-hash', displayName: 'Old Name' },
    { username: 'new@example.test', password: 'new-hash', displayName: 'New Name' },
  );
  assert.equal(updated, false);
});
