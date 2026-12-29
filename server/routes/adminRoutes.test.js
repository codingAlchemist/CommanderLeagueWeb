const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');
const { registerAdminRoutes } = require('./adminRoutes');

test('registerAdminRoutes creates an admin via POST /api/admins', async () => {
    const app = express();
    app.use(express.json());

    let savedAdmins = [
        {
            username: 'owner@example.com',
            password: 'initial-pass',
            createdAt: '2024-01-01T00:00:00.000Z',
        },
    ];

    registerAdminRoutes(app, {
        readAdmins: async () => savedAdmins,
        createAdminRecord: async (admin) => {
            savedAdmins.push(admin);
        },
        signupToken: 'owner-invite-token',
    });

    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = server.address().port;

    try {
        const response = await fetch(`http://127.0.0.1:${port}/api/admins`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: 'new-admin@example.com',
                password: 'super-secret',
                token: 'owner-invite-token',
            }),
        });

        assert.equal(response.status, 201);
        const payload = await response.json();
        assert.equal(payload.username, 'new-admin@example.com');
        assert.equal(payload.password, undefined);
        assert.equal(savedAdmins.length, 2);
        assert.equal(await bcrypt.compare('super-secret', savedAdmins[1].password), true);
    } finally {
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve()))
        );
    }
});

test('registerAdminRoutes rejects an invalid admin sign-up token', async () => {
    const app = express();
    app.use(express.json());

    registerAdminRoutes(app, {
        readAdmins: async () => [],
        createAdminRecord: async () => { },
        signupToken: 'owner-invite-token',
    });

    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = server.address().port;

    try {
        const response = await fetch(`http://127.0.0.1:${port}/api/admins`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: 'new-admin@example.com',
                password: 'super-secret',
                token: 'wrong-token',
            }),
        });

        assert.equal(response.status, 403);
    } finally {
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve()))
        );
    }
});

test('registerAdminRoutes updates an admin via PATCH /api/admins/:username', async () => {
    const app = express();
    app.use(express.json());

    let savedAdmins = [
        {
            username: 'owner@example.com',
            password: 'initial-pass',
            createdAt: '2024-01-01T00:00:00.000Z',
        },
    ];

    registerAdminRoutes(app, {
        readAdmins: async () => savedAdmins,
        updateAdminRecord: async (existing, updated) => {
            savedAdmins = savedAdmins.map((admin) => admin.username === existing.username ? updated : admin);
            return true;
        },
    });

    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = server.address().port;

    try {
        const unauthorized = await fetch(`http://127.0.0.1:${port}/api/admins/owner@example.com`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: 'brand-new-pass', currentPassword: 'wrong-password' }),
        });
        assert.equal(unauthorized.status, 401);
        assert.equal(savedAdmins[0].password, 'initial-pass');

        const response = await fetch(`http://127.0.0.1:${port}/api/admins/owner@example.com`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                currentPassword: 'initial-pass',
                password: 'brand-new-pass',
            }),
        });

        assert.equal(response.status, 200);
        const payload = await response.json();
        assert.equal(payload.password, undefined);
        assert.equal(await bcrypt.compare('brand-new-pass', savedAdmins[0].password), true);
    } finally {
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve()))
        );
    }
});

test('registerAdminRoutes deletes an admin via DELETE /api/admins/:username', async () => {
    const app = express();
    app.use(express.json());

    let savedAdmins = [
        {
            username: 'owner@example.com',
            password: 'initial-pass',
            createdAt: '2024-01-01T00:00:00.000Z',
        },
        {
            username: 'backup@example.com',
            password: 'backup-pass',
            createdAt: '2024-01-02T00:00:00.000Z',
        },
    ];

    registerAdminRoutes(app, {
        readAdmins: async () => savedAdmins,
        deleteAdminRecord: async (existing) => {
            savedAdmins = savedAdmins.filter((admin) => admin.username !== existing.username);
            return true;
        },
    });

    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const port = server.address().port;

    try {
        const response = await fetch(`http://127.0.0.1:${port}/api/admins/backup@example.com`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentPassword: 'backup-pass' }),
        });

        assert.equal(response.status, 200);
        const payload = await response.json();
        assert.equal(payload.deleted.username, 'backup@example.com');
        assert.equal(payload.deleted.password, undefined);
        assert.equal(savedAdmins.length, 1);
    } finally {
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve()))
        );
    }
});

test('password change verifies the selected admin and preserves other accounts', async () => {
    const app = express();
    app.use(express.json());
    let admins = [
        { username: 'owner@example.test', password: 'owner-password', createdAt: '2024-01-01T00:00:00.000Z' },
        { username: 'backup@example.test', password: 'backup-password', createdAt: '2024-01-02T00:00:00.000Z' },
    ];
    registerAdminRoutes(app, {
        readAdmins: async () => admins,
        updateAdminRecord: async (existing, updated) => {
            admins = admins.map((admin) => admin.username === existing.username ? updated : admin);
            return true;
        },
    });
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const post = (url, method, body) => fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    try {
        const wrong = await post('/api/admin/password', 'PATCH', {
            username: 'backup@example.test', currentPassword: 'owner-password', newPassword: 'new-password',
        });
        assert.equal(wrong.status, 401);
        assert.equal(admins[1].password, 'backup-password');

        const changed = await post('/api/admin/password', 'PATCH', {
            username: 'BACKUP@example.test', currentPassword: 'backup-password', newPassword: 'new-password',
        });
        assert.equal(changed.status, 200);
        assert.equal(admins[0].password, 'owner-password');
        assert.equal(await bcrypt.compare('new-password', admins[1].password), true);

        const oldLogin = await post('/api/admin/login', 'POST', {
            username: 'backup@example.test', password: 'backup-password',
        });
        assert.equal(oldLogin.status, 401);
        const newLogin = await post('/api/admin/login', 'POST', {
            username: 'backup@example.test', password: 'new-password',
        });
        assert.equal(newLogin.status, 200);
        const listing = await fetch(`${base}/api/admins`);
        assert.ok((await listing.json()).every((admin) => !('password' in admin)));
    } finally {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
});

test('password change rejects a stale account update', async () => {
    const app = express();
    app.use(express.json());
    registerAdminRoutes(app, {
        readAdmins: async () => [{ username: 'owner@example.test', password: 'old-password' }],
        updateAdminRecord: async () => false,
    });
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/password`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: 'owner@example.test', currentPassword: 'old-password', newPassword: 'new-password',
            }),
        });
        assert.equal(response.status, 409);
    } finally {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
});
