const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const dotenv = require('dotenv');
const pg = require('pg');

test('database configuration loads the server .env regardless of working directory', (t) => {
  const config = t.mock.method(dotenv, 'config', () => ({}));
  t.mock.method(pg, 'Pool', function MockPool() {
    this.on = () => {};
  });

  require('./db');

  assert.equal(config.mock.calls[0].arguments[0].path, path.join(__dirname, '..', '.env'));
});
