const pool = require('../config/db');
const { hashLegacyPassword } = require('../config/adminPassword');

const achievements = require('../data/achievements.json');
const adminCredentials = require('../data/admin-credentials.json');
const weekState = require('../data/week-state.json');
const pods = require('../data/pods.json');
const playerDecks = require('../data/playerDecks.json');

async function seedAdmin(client) {
  await client.query(
    `INSERT INTO admins (username, password)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [adminCredentials.username, await hashLegacyPassword(adminCredentials.password)],
  );
}

async function seedAchievements(client) {
  for (const achievement of achievements) {
    await client.query(
      `INSERT INTO achievements (id, title, description, rarity, category, points, reward)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         title = excluded.title,
         description = excluded.description,
         rarity = excluded.rarity,
         category = excluded.category,
         points = excluded.points,
         reward = excluded.reward`,
      [
        achievement.id,
        achievement.title,
        achievement.description,
        achievement.rarity,
        achievement.category,
        achievement.points,
        achievement.reward || '',
      ],
    );
  }
}

async function seedWeekState(client) {
  await client.query(
    `INSERT INTO week_state (id, current_week, started_weeks, total_weeks, updated_at)
     VALUES (1, $1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET
       current_week = excluded.current_week,
       started_weeks = excluded.started_weeks,
       total_weeks = excluded.total_weeks,
       updated_at = excluded.updated_at`,
    [weekState.currentWeek, weekState.startedWeeks, weekState.totalWeeks, weekState.updatedAt],
  );
}

async function seedPlayerFullDecks(client) {
  for (const [playerName, deck] of Object.entries(playerDecks)) {
    await client.query(
      `INSERT INTO player_full_decks (player_name, deck)
       VALUES ($1, $2)
       ON CONFLICT (player_name) DO UPDATE SET deck = excluded.deck, updated_at = now()`,
      [playerName, JSON.stringify(deck)],
    );
  }
}

async function seedPods(client) {
  for (const weekEntry of pods) {
    await client.query(
      `INSERT INTO weeks (week_number, created_at)
       VALUES ($1, $2)
       ON CONFLICT (week_number) DO UPDATE SET created_at = excluded.created_at`,
      [weekEntry.week, weekEntry.createdAt || new Date().toISOString()],
    );

    for (const group of weekEntry.groups || []) {
      await client.query(
        `INSERT INTO pods (week_number, group_number, winner_id, player_snapshots)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (week_number, group_number) DO UPDATE SET
           winner_id = excluded.winner_id,
           player_snapshots = excluded.player_snapshots`,
        [weekEntry.week, group.groupNumber, group.winnerId || null, JSON.stringify(group.players || [])],
      );
    }
  }
}

async function seed({ achievementsOnly = false } = {}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (achievementsOnly) {
      await seedAchievements(client);
    } else {
      await seedAdmin(client);
      await seedAchievements(client);
      await seedWeekState(client);
      await seedPlayerFullDecks(client);
      await seedPods(client);
    }
    await client.query('COMMIT');
    console.log('Seed complete.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed({ achievementsOnly: process.argv.includes('--achievements-only') }).catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
