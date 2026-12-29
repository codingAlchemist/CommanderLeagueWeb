# Commander Sign-Up Server

Backend API server for the Commander Pre-Con League sign-up application.

## Setup

1. Install dependencies:
```bash
cd server
npm install
```

2. Configure PostgreSQL using `server/.env` or environment variables:
```dotenv
PGHOST=localhost
PGPORT=5432
PGDATABASE=your_database
PGUSER=your_username
PGPASSWORD=your_password
```

The server, migrations, and seed script load `server/.env` regardless of the
working directory. Existing environment variables take precedence. Keep this
file private; it is ignored by Git.

3. Start the server:
```bash
npm start
```

For development with auto-reload:
```bash
npm run dev
```

Set `ADMIN_SIGNUP_TOKEN` in the server environment before starting the server. This secret is required to create a new admin account and must not be added to the Angular application.

## API Endpoints

- `GET /api/health` - Health check
- `GET /api/signups` - Get all signups
- `POST /api/signups` - Create a new signup
- `DELETE /api/signups/:id` - Delete a signup
- `GET /api/week-state` - Get current league week state
- `PUT /api/week-state/current` - Start/set current week

### Games

Apply the migrations with `npm run migrate` from the `server` directory first.
The join-code length migration replaces existing codes longer than six
characters; previously shared codes for those games will stop working.
Game responses contain `id`, an array of player IDs in `players`, `joinCode`,
the winning player ID (or `null`) in `winner`, and `start` and `end` timestamps.

- `POST /api/games` - Create an empty game and generate its six-character alphanumeric join code.
- `GET /api/games` - List games.
- `GET /api/games/:id` - Get a game.
- `POST /api/games/join` - Join with `{ "joinCode": "...", "playerId": "..." }`.
- `POST /api/games/:id/start` - Start a game with three to six players.
- `PATCH /api/games/:id/winner` - Set a participant as winner with `{ "winner": "player-id" }` while the game is in progress.
- `POST /api/games/:id/end` - End a game in progress; a winner is optional.
- `DELETE /api/games/:id` - Delete a game.

Players can join only before a game starts, up to a maximum of six. These routes
do not authenticate callers, and join codes are visible in game responses; they
must not be treated as access-control secrets.

## Data Storage

Signup data is stored in `server/data/signups.json`.
Week progression data is stored in `server/data/week-state.json`.

## Seeding

Run `npm run migrate` before seeding. To update only achievement records and
rewards from `server/data/achievements.json`, run
`npm run seed -- --achievements-only` from the `server` directory. This leaves
the other seed data unchanged. Run `npm run seed` without the flag to seed all
data.
