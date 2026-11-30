const { randomInt } = require('crypto');
const pool = require('../config/db');

const JOIN_CODE_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

const GAME_SELECT = `
  SELECT g.id, g.join_code, g.winner_id, g.start_at, g.end_at,
         ARRAY(SELECT gp.player_id FROM game_players gp
               WHERE gp.game_id = g.id ORDER BY gp.player_id) AS players
  FROM games g`;

/** Convert a game query row into the public Game response shape. */
function toGame(row) {
  return {
    id: row.id,
    players: row.players,
    joinCode: row.join_code,
    winner: row.winner_id,
    start: row.start_at,
    end: row.end_at,
  };
}

/** Create an error that the route handler returns with the given HTTP status. */
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

/** Reject missing, empty, or whitespace-padded strings with a 400 response. */
function requireString(value, name) {
  if (typeof value !== 'string' || value.trim() === '' || value !== value.trim()) {
    throw httpError(400, `${name} must be a non-empty string without surrounding whitespace`);
  }
}

/** Run a callback on one database client, committing on success and rolling back on failure. */
async function transaction(db, callback) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** Lock a game by its id or join_code until the transaction ends, or throw a 404. */
async function lockedGame(client, column, value) {
  const result = await client.query(`SELECT id, start_at, end_at FROM games WHERE ${column} = $1 FOR UPDATE`, [value]);
  if (!result.rows.length) throw httpError(404, 'Game not found');
  return result.rows[0];
}

/** Fetch a game with its player IDs, returning null when it does not exist. */
async function getGame(db, id) {
  const result = await db.query(`${GAME_SELECT} WHERE g.id = $1`, [id]);
  return result.rows.length ? toGame(result.rows[0]) : null;
}

/** Register game lifecycle endpoints; db may be supplied for testing. */
function registerGameRoutes(app, db = pool) {
  /** Convert expected errors to HTTP responses and log unexpected failures. */
  function handle(handler) {
    return async (req, res) => {
      try {
        await handler(req, res);
      } catch (error) {
        if (error.status) return res.status(error.status).json({ error: error.message });
        console.error('Game route error:', error);
        return res.status(500).json({ error: 'Game operation failed' });
      }
    };
  }

  /** Create an empty game with a generated six-character alphanumeric join code. */
  app.post('/api/games', handle(async (_req, res) => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const joinCode = Array.from({ length: 6 }, () =>
        JOIN_CODE_CHARACTERS[randomInt(JOIN_CODE_CHARACTERS.length)]).join('');
      const result = await db.query(
        `INSERT INTO games (join_code) VALUES ($1)
         ON CONFLICT (join_code) DO NOTHING
         RETURNING id, join_code, winner_id, start_at, end_at`,
        [joinCode],
      );
      if (result.rows.length) return res.status(201).json(toGame({ ...result.rows[0], players: [] }));
    }
    throw new Error('Unable to generate a unique game join code after 10 attempts');
  }));

  /** List all games, including their player IDs and join codes. */
  app.get('/api/games', handle(async (_req, res) => {
    const result = await db.query(`${GAME_SELECT} ORDER BY g.id`);
    res.json(result.rows.map(toGame));
  }));

  /** Fetch a game by ID, or return 404 if it does not exist. */
  app.get('/api/games/:id', handle(async (req, res) => {
    const game = await getGame(db, req.params.id);
    if (!game) throw httpError(404, 'Game not found');
    res.json(game);
  }));

  /** Add an existing player by join code before the game starts, up to six players. */
  app.post('/api/games/join', handle(async (req, res) => {
    const { joinCode, playerId } = req.body || {};
    requireString(joinCode, 'joinCode');
    requireString(playerId, 'playerId');
    if (!/^[A-Za-z0-9]{1,6}$/.test(joinCode)) throw httpError(400, 'joinCode must be alphanumeric and no longer than six characters');

    const game = await transaction(db, async (client) => {
      const current = await lockedGame(client, 'join_code', joinCode);
      if (current.start_at || current.end_at) throw httpError(409, 'Game has already started');
      const players = await client.query('SELECT player_id FROM game_players WHERE game_id = $1', [current.id]);
      if (players.rows.some((player) => player.player_id === playerId)) throw httpError(409, 'Player has already joined');
      if (players.rows.length >= 6) throw httpError(409, 'Game already has six players');
      const player = await client.query('SELECT id FROM players WHERE id = $1', [playerId]);
      if (!player.rows.length) throw httpError(404, 'Player not found');
      await client.query('INSERT INTO game_players (game_id, player_id) VALUES ($1, $2)', [current.id, playerId]);
      return getGame(client, current.id);
    });
    res.json(game);
  }));

  /** Start an unstarted game once it has three to six players. */
  app.post('/api/games/:id/start', handle(async (req, res) => {
    const game = await transaction(db, async (client) => {
      const current = await lockedGame(client, 'id', req.params.id);
      if (current.start_at || current.end_at) throw httpError(409, 'Game has already started');
      const players = await client.query('SELECT player_id FROM game_players WHERE game_id = $1', [current.id]);
      if (players.rows.length < 3 || players.rows.length > 6) {
        throw httpError(409, 'A game must have three to six players to start');
      }
      await client.query('UPDATE games SET start_at = now() WHERE id = $1', [current.id]);
      return getGame(client, current.id);
    });
    res.json(game);
  }));

  /** Set a participating player as the winner while the game is in progress. */
  app.patch('/api/games/:id/winner', handle(async (req, res) => {
    const { winner } = req.body || {};
    requireString(winner, 'winner');
    const game = await transaction(db, async (client) => {
      const current = await lockedGame(client, 'id', req.params.id);
      if (!current.start_at || current.end_at) throw httpError(409, 'Game must be in progress');
      const player = await client.query(
        'SELECT player_id FROM game_players WHERE game_id = $1 AND player_id = $2',
        [current.id, winner],
      );
      if (!player.rows.length) throw httpError(400, 'Winner must be a player in the game');
      await client.query('UPDATE games SET winner_id = $2 WHERE id = $1', [current.id, winner]);
      return getGame(client, current.id);
    });
    res.json(game);
  }));

  /** End an in-progress game; recording a winner is optional. */
  app.post('/api/games/:id/end', handle(async (req, res) => {
    const game = await transaction(db, async (client) => {
      const current = await lockedGame(client, 'id', req.params.id);
      if (!current.start_at || current.end_at) throw httpError(409, 'Game must be in progress');
      await client.query('UPDATE games SET end_at = now() WHERE id = $1', [current.id]);
      return getGame(client, current.id);
    });
    res.json(game);
  }));

  /** Delete a game and its player associations, or return 404 if it is absent. */
  app.delete('/api/games/:id', handle(async (req, res) => {
    const result = await db.query('DELETE FROM games WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows.length) throw httpError(404, 'Game not found');
    res.status(204).end();
  }));

  return app;
}

module.exports = { registerGameRoutes };
