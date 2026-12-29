const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

function runSeed(achievementsOnly) {
  const script = `
    const fixtures = {
      './server/data/achievements.json': [{ id: 'ach-1', title: 'Test' }],
      './server/data/admin-credentials.json': { username: 'test', password: 'test' },
      './server/data/week-state.json': { currentWeek: null, startedWeeks: [], totalWeeks: 8 },
      './server/data/pods.json': [{ week: 1, groups: [{ groupNumber: 1 }] }],
      './server/data/playerDecks.json': { test: {} },
    };
    for (const [file, value] of Object.entries(fixtures)) {
      require.cache[require.resolve(file)] = { exports: value };
    }
    const statements = [];
    const client = {
      async query(sql) { statements.push(sql); return { rows: [] }; },
      release() {},
    };
    require.cache[require.resolve('./server/config/db')] = {
      exports: {
        async connect() { return client; },
        async end() { process.stdout.write(JSON.stringify(statements)); },
      },
    };
    console.log = () => {};
    require('./server/migrations/seed');
  `;
  const result = spawnSync(
    process.execPath,
    ['-e', script, ...(achievementsOnly ? ['--', '--achievements-only'] : [])],
    { cwd: path.join(__dirname, '../..'), encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('full seed preserves other fixtures without writing signups', () => {
  const statements = runSeed(false);
  for (const table of ['admins', 'achievements', 'week_state', 'player_full_decks', 'weeks', 'pods']) {
    assert.ok(statements.some((sql) => sql.includes(`INSERT INTO ${table} `)), table);
  }
  assert.ok(!statements.some((sql) =>
    /\b(?:INSERT INTO|DELETE FROM)\s+(?:players|decks|deck_cards|player_achievements)\b/i.test(sql),
  ));
});

test('achievements-only seed still excludes other fixtures', () => {
  const statements = runSeed(true);
  const inserts = statements.filter((sql) => /^\s*INSERT INTO/i.test(sql));
  assert.equal(inserts.length, 1);
  assert.match(inserts[0], /INSERT INTO achievements\b/);
});
