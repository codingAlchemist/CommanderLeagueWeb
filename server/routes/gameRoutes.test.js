const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { registerGameRoutes } = require('./gameRoutes');

function createDatabase({ collisions = 0 } = {}) {
  const games = new Map();
  const playerIds = new Set(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
  let nextId = 1;
  let insertAttempts = 0;

  async function query(text, values = []) {
    const sql = text.replace(/\s+/g, ' ').trim();
    if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [] };
    if (sql.startsWith('INSERT INTO games ')) {
      insertAttempts += 1;
      if (insertAttempts <= collisions) return { rows: [] };
      const game = { id: nextId++, join_code: values[0], winner_id: null, start_at: null, end_at: null, players: [] };
      games.set(String(game.id), game);
      return { rows: [game] };
    }
    if (sql.startsWith('SELECT g.id, g.join_code')) {
      const selected = sql.includes('WHERE g.id = $1') ? [games.get(String(values[0]))].filter(Boolean) : [...games.values()];
      return { rows: selected.map((game) => ({ ...game, players: [...game.players].sort() })) };
    }
    if (sql.startsWith('SELECT id, start_at, end_at FROM games')) {
      const game = sql.includes('WHERE join_code = $1')
        ? [...games.values()].find((item) => item.join_code === values[0])
        : games.get(String(values[0]));
      assert.match(sql, /FOR UPDATE$/);
      return { rows: game ? [game] : [] };
    }
    if (sql.startsWith('SELECT player_id FROM game_players')) {
      const game = games.get(String(values[0]));
      return { rows: game.players.filter((id) => !sql.includes('AND player_id = $2') || id === values[1]).map((id) => ({ player_id: id })) };
    }
    if (sql === 'SELECT id FROM players WHERE id = $1') {
      return { rows: playerIds.has(values[0]) ? [{ id: values[0] }] : [] };
    }
    if (sql.startsWith('INSERT INTO game_players ')) {
      games.get(String(values[0])).players.push(values[1]);
      return { rows: [] };
    }
    if (sql.startsWith('UPDATE games SET start_at')) {
      games.get(String(values[0])).start_at = new Date('2026-01-01T10:00:00Z');
      return { rows: [] };
    }
    if (sql.startsWith('UPDATE games SET winner_id')) {
      games.get(String(values[0])).winner_id = values[1];
      return { rows: [] };
    }
    if (sql.startsWith('UPDATE games SET end_at')) {
      games.get(String(values[0])).end_at = new Date('2026-01-01T11:00:00Z');
      return { rows: [] };
    }
    if (sql.startsWith('DELETE FROM games')) {
      const found = games.delete(String(values[0]));
      return { rows: found ? [{ id: values[0] }] : [] };
    }
    throw new Error(`Unexpected SQL: ${sql}`);
  }

  return { query, connect: async () => ({ query, release() {} }), getInsertAttempts: () => insertAttempts };
}

test('game routes enforce player limits and the game lifecycle', async () => {
  const app = express();
  app.use(express.json());
  const db = createDatabase({ collisions: 1 });
  registerGameRoutes(app, db);
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/games`;
  async function request(path = '', method = 'GET', body) {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: response.status === 204 ? null : await response.json() };
  }

  try {
    const created = await request('', 'POST');
    assert.equal(created.status, 201);
    const { id, joinCode } = created.body;
    assert.match(joinCode, /^[A-Za-z0-9]{6}$/);
    assert.equal(db.getInsertAttempts(), 2);
    assert.deepEqual(created.body.players, []);
    assert.equal((await request()).body.length, 1);
    assert.equal((await request(`/${id}`)).body.id, id);
    assert.equal((await request('/missing')).status, 404);
    assert.equal((await request('/join', 'POST', { joinCode: 'bad!', playerId: 'p1' })).status, 400);
    assert.equal((await request('/join', 'POST', { joinCode: 'ABC1234', playerId: 'p1' })).status, 400);
    assert.equal((await request('/join', 'POST', { joinCode, playerId: 'missing' })).status, 404);
    assert.equal((await request('/join', 'POST', { joinCode, playerId: 'p1' })).status, 200);
    assert.equal((await request('/join', 'POST', { joinCode, playerId: 'p1' })).status, 409);
    assert.equal((await request('/join', 'POST', { joinCode, playerId: 'p2' })).status, 200);
    assert.equal((await request(`/${id}/start`, 'POST')).status, 409);
    for (const playerId of ['p3', 'p4', 'p5', 'p6']) {
      assert.equal((await request('/join', 'POST', { joinCode, playerId })).status, 200);
    }
    assert.equal((await request('/join', 'POST', { joinCode, playerId: 'p7' })).status, 409);
    assert.equal((await request(`/${id}/start`, 'POST')).status, 200);
    assert.equal((await request('/join', 'POST', { joinCode, playerId: 'p7' })).status, 409);
    assert.equal((await request(`/${id}/winner`, 'PATCH', { winner: 'p7' })).status, 400);
    assert.equal((await request(`/${id}/winner`, 'PATCH', { winner: 'p1' })).body.winner, 'p1');
    const ended = await request(`/${id}/end`, 'POST');
    assert.equal(ended.status, 200);
    assert.equal(ended.body.end, '2026-01-01T11:00:00.000Z');
    assert.equal((await request(`/${id}/end`, 'POST')).status, 409);
    assert.equal((await request(`/${id}/winner`, 'PATCH', { winner: 'p2' })).status, 409);
    assert.equal((await request(`/${id}`, 'DELETE')).status, 204);
    assert.equal((await request(`/${id}`)).status, 404);

    const second = (await request('', 'POST')).body;
    for (const playerId of ['p1', 'p2', 'p3']) {
      assert.equal((await request('/join', 'POST', { joinCode: second.joinCode, playerId })).status, 200);
    }
    assert.equal((await request(`/${second.id}/start`, 'POST')).status, 200);
    const noWinner = await request(`/${second.id}/end`, 'POST');
    assert.equal(noWinner.status, 200);
    assert.equal(noWinner.body.winner, null);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
