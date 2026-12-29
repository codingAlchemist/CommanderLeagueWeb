const crypto = require('crypto');
const Admin = require('../models/Admin');
const adminStore = require('../config/adminStore');
const { isValidNewPassword, verifyPassword, hashPassword } = require('../config/adminPassword');

function findAdmin(admins, username) {
    const normalized = typeof username === 'string' ? username.trim().toLowerCase() : '';
    return admins.find((admin) => admin.username.trim().toLowerCase() === normalized);
}

function publicAdmin(admin) {
    return { username: admin.username, createdAt: admin.createdAt };
}

function tokensMatch(candidate, configuredToken) {
    if (typeof candidate !== 'string') return false;
    const actual = Buffer.from(candidate);
    const expected = Buffer.from(configuredToken);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function getAdmins({ readAdmins = adminStore.readAdmins } = {}) {
    return async (_req, res) => {
        try {
            res.json((await readAdmins()).map(publicAdmin));
        } catch (error) {
            console.error('Error fetching admins:', error);
            res.status(500).json({ error: 'Failed to fetch admins' });
        }
    };
}

function createAdmin({ readAdmins = adminStore.readAdmins, createAdminRecord = adminStore.createAdminRecord, signupToken } = {}) {
    const configuredSignupToken = typeof signupToken === 'string' ? signupToken : process.env.ADMIN_SIGNUP_TOKEN || '';
    return async (req, res) => {
        try {
            const { username, password, token } = req.body || {};
            const trimmedUsername = typeof username === 'string' ? username.trim() : '';
            if (!configuredSignupToken || !tokensMatch(token, configuredSignupToken)) {
                return res.status(403).json({ error: 'A valid admin sign-up token is required' });
            }
            if (!trimmedUsername || !isValidNewPassword(password)) {
                return res.status(400).json({ error: 'Username and a password of at least 8 characters and at most 72 UTF-8 bytes are required' });
            }
            if (findAdmin(await readAdmins(), trimmedUsername)) {
                return res.status(409).json({ error: 'An admin with that username already exists' });
            }
            const admin = Admin.fromRequest({
                username: trimmedUsername,
                password: await hashPassword(password),
            }).toJSON();
            await createAdminRecord(admin);
            return res.status(201).json(publicAdmin(admin));
        } catch (error) {
            if (error?.code === '23505') {
                return res.status(409).json({ error: 'An admin with that username already exists' });
            }
            console.error('Error creating admin:', error);
            return res.status(500).json({ error: 'Failed to create admin' });
        }
    };
}

function updateAdmin({ readAdmins = adminStore.readAdmins, updateAdminRecord = adminStore.updateAdminRecord } = {}) {
    return async (req, res) => {
        try {
            const { username, password, currentPassword, displayName } = req.body || {};
            const nextUsername = typeof username === 'string' ? username.trim() : req.params.username.trim();
            if (!nextUsername || typeof currentPassword !== 'string' ||
                (username !== undefined && (typeof username !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextUsername))) ||
                (displayName !== undefined && (typeof displayName !== 'string' || !displayName.trim() || displayName.trim().length > 100)) ||
                (password !== undefined && !isValidNewPassword(password))) {
                return res.status(400).json({ error: 'Enter a valid email, account name, current password, and new password' });
            }
            const admins = await readAdmins();
            const existing = findAdmin(admins, req.params.username);
            if (!existing || !(await verifyPassword(currentPassword, existing.password))) {
                return res.status(401).json({ error: 'Invalid admin credentials' });
            }
            const duplicate = findAdmin(admins, nextUsername);
            if (duplicate && duplicate.username !== existing.username) {
                return res.status(409).json({ error: 'An admin with that username already exists' });
            }
            const updated = {
                ...existing,
                username: nextUsername,
                displayName: displayName === undefined ? existing.displayName : displayName.trim(),
                password: password === undefined ? existing.password : await hashPassword(password),
            };
            if (!(await updateAdminRecord(existing, updated))) {
                return res.status(409).json({ error: 'Admin account changed; please retry' });
            }
            return res.json({ ...publicAdmin(updated), displayName: updated.displayName || '' });
        } catch (error) {
            if (error?.code === '23505') {
                return res.status(409).json({ error: 'An admin with that username already exists' });
            }
            console.error('Error updating admin:', error);
            return res.status(500).json({ error: 'Failed to update admin' });
        }
    };
}

function deleteAdmin({ readAdmins = adminStore.readAdmins, deleteAdminRecord = adminStore.deleteAdminRecord } = {}) {
    return async (req, res) => {
        try {
            const { currentPassword } = req.body || {};
            if (typeof currentPassword !== 'string') {
                return res.status(400).json({ error: 'Current password is required' });
            }
            const admin = findAdmin(await readAdmins(), req.params.username);
            if (!admin || !(await verifyPassword(currentPassword, admin.password))) {
                return res.status(401).json({ error: 'Invalid admin credentials' });
            }
            if (!(await deleteAdminRecord(admin))) {
                return res.status(409).json({ error: 'Admin account changed; please retry' });
            }
            return res.json({ deleted: publicAdmin(admin) });
        } catch (error) {
            console.error('Error deleting admin:', error);
            return res.status(500).json({ error: 'Failed to delete admin' });
        }
    };
}

function loginAdmin({ readAdmins = adminStore.readAdmins } = {}) {
    return async (req, res) => {
        const { username, password } = req.body || {};
        if (typeof username !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ error: 'Username and password are required' });
        }
        try {
            const admin = findAdmin(await readAdmins(), username);
            if (!admin || !(await verifyPassword(password, admin.password))) {
                return res.status(401).json({ error: 'Invalid credentials' });
            }
            return res.json({ authenticated: true, isAdmin: true, displayName: admin.displayName || '' });
        } catch (error) {
            console.error('Error validating admin credentials:', error);
            return res.status(500).json({ error: 'Failed to validate admin credentials' });
        }
    };
}

function updateAdminPassword({ readAdmins = adminStore.readAdmins, updateAdminRecord = adminStore.updateAdminRecord } = {}) {
    return async (req, res) => {
        const { username, currentPassword, newPassword } = req.body || {};
        if (typeof username !== 'string' || !username.trim() ||
            typeof currentPassword !== 'string' || !isValidNewPassword(newPassword)) {
            return res.status(400).json({ error: 'Username, current password, and a new password of at least 8 characters and at most 72 UTF-8 bytes are required' });
        }
        try {
            const admin = findAdmin(await readAdmins(), username);
            if (!admin || !(await verifyPassword(currentPassword, admin.password))) {
                return res.status(401).json({ error: 'Current password or username is incorrect' });
            }
            const updated = { ...admin, password: await hashPassword(newPassword) };
            if (!(await updateAdminRecord(admin, updated))) {
                return res.status(409).json({ error: 'Admin account changed; please retry' });
            }
            return res.json({ success: true });
        } catch (error) {
            console.error('Failed to update admin password:', error);
            return res.status(500).json({ error: 'Failed to update admin password' });
        }
    };
}

function registerAdminRoutes(app, dependencies = {}) {
    app.get('/api/admins', getAdmins(dependencies));
    app.post('/api/admins', createAdmin(dependencies));
    app.patch('/api/admins/:username', updateAdmin(dependencies));
    app.delete('/api/admins/:username', deleteAdmin(dependencies));
    app.post('/api/admin/login', loginAdmin(dependencies));
    app.patch('/api/admin/password', updateAdminPassword(dependencies));
    return app;
}

module.exports = { getAdmins, createAdmin, updateAdmin, deleteAdmin, loginAdmin, updateAdminPassword, registerAdminRoutes };
