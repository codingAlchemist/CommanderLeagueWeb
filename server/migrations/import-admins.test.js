const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

function runImport(invalid) {
  const script = `
    const assert = require('node:assert/strict');
    const bcrypt = require('./server/node_modules/bcryptjs');
    const statements = [];
    require('node:fs/promises').readFile = async () => JSON.stringify([
      { username: 'owner@example.test', password: 'legacy-password' },
      ${invalid ? "{ username: '', password: 'test-password' }" : "{ username: 'existing@example.test', password: 'existing-password' }"}
    ]);
    const client = {
      async query(sql, params) {
        statements.push(sql);
        if (params) {
          assert.ok(!sql.includes('DO UPDATE'));
          assert.ok(sql.includes('DO NOTHING'));
          const expected = params[0] === 'owner@example.test' ? 'legacy-password' : 'existing-password';
          assert.equal(await bcrypt.compare(expected, params[1]), true);
          return { rowCount: params[0] === 'owner@example.test' ? 1 : 0 };
        }
        return { rowCount: 0 };
      },
      release() {},
    };
    require.cache[require.resolve('./server/config/db')] = {
      exports: {
        async connect() { return client; },
        async end() { process.stdout.write(JSON.stringify(statements)); },
      },
    };
    console.log = () => {};
    require('./server/migrations/import-admins');
  `;
  const result = spawnSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '../..'),
    encoding: 'utf8',
  });
  return { ...result, statements: JSON.parse(result.stdout) };
}

test('admin import hashes legacy passwords and leaves existing accounts unchanged', () => {
  const result = runImport(false);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.statements.includes('COMMIT'));
  assert.ok(!result.statements.includes('ROLLBACK'));
});

test('admin import rolls back on invalid legacy data', () => {
  const result = runImport(true);
  assert.equal(result.status, 1);
  assert.ok(result.statements.includes('ROLLBACK'));
  assert.ok(!result.statements.includes('COMMIT'));
});
