const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');
const { registerAdminRoutes } = require('./adminRoutes');

async function setup() {
  const app = express();
  app.use(express.json());
  const admins = [
    { username: 'admin@example.test', password: 'old-password', displayName: 'Original' },
    { username: 'other@example.test', password: 'other-password', displayName: 'Other' },
  ];
  registerAdminRoutes(app, {
    readAdmins: async () => admins,
    updateAdminRecord: async (existing, updated) => {
      const index = admins.indexOf(existing);
      if (index < 0) return false;
      admins[index] = updated;
      return true;
    },
  });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (url, method, body) => fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const close = () => new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve()));
  return { admins, request, close };
}

test('admin can update name, login email and password without affecting another account', async () => {
  const { admins, request, close } = await setup();
  try {
    const response = await request('/api/admins/admin%40example.test', 'PATCH', {
      username: 'new@example.test',
      displayName: ' New Name ',
      currentPassword: 'old-password',
      password: 'new-password',
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.username, 'new@example.test');
    assert.equal(payload.displayName, 'New Name');
    assert.equal(payload.password, undefined);
    assert.equal(await bcrypt.compare('new-password', admins[0].password), true);
    assert.equal(admins[1].username, 'other@example.test');
    assert.equal(admins[1].password, 'other-password');

    const login = await request('/api/admin/login', 'POST', {
      username: 'new@example.test', password: 'new-password',
    });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).displayName, 'New Name');
  } finally {
    await close();
  }
});

test('profile changes require the current password and reject duplicate emails', async () => {
  const { admins, request, close } = await setup();
  try {
    const wrong = await request('/api/admins/admin%40example.test', 'PATCH', {
      username: 'new@example.test', displayName: 'New Name', currentPassword: 'incorrect',
    });
    assert.equal(wrong.status, 401);
    const duplicate = await request('/api/admins/admin%40example.test', 'PATCH', {
      username: 'OTHER@example.test', displayName: 'New Name', currentPassword: 'old-password',
    });
    assert.equal(duplicate.status, 409);
    assert.equal(admins[0].username, 'admin@example.test');
    assert.equal(admins[0].displayName, 'Original');
  } finally {
    await close();
  }
});

test('name-only updates retain the existing password and validate account fields', async () => {
  const { admins, request, close } = await setup();
  try {
    const invalid = await request('/api/admins/admin%40example.test', 'PATCH', {
      username: 'not-an-email', displayName: ' ', currentPassword: 'old-password',
    });
    assert.equal(invalid.status, 400);
    const updated = await request('/api/admins/admin%40example.test', 'PATCH', {
      username: 'admin@example.test', displayName: 'New Name', currentPassword: 'old-password',
    });
    assert.equal(updated.status, 200);
    assert.equal(admins[0].password, 'old-password');
    assert.equal(admins[0].displayName, 'New Name');
  } finally {
    await close();
  }
});
