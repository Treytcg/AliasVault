/* =========================================================================
 * ALIAS VAULT — users.js
 * Multi-account store, role-based access rules, admin PIN, audit log.
 * Depends on: auth.js (AVCrypto). Consumed by: session.js, script.js.
 *
 * Storage: localStorage['aliasVault.auth.v1'] =
 * {
 *   users: [{ id, username, role: 'admin'|'standard', cred: {hash,salt,method,iterations},
 *             pwVersion, gender: 'male'|'female'|null, datasetSize, fullDataset,
 *             created, lastLogin }],
 *   pin:  { hash, salt, method, iterations },   // admin PIN, hashed like a password
 *   log:  [{ t, event, detail }]                // capped local audit log
 * }
 * No plaintext secrets are ever written here.
 * ========================================================================= */
'use strict';

const Users = {
  KEY: 'aliasVault.auth.v1',
  LOG_CAP: 300,
  MIN_DATASET: 366,
  MAX_DATASET: 1000,
  data: null,

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      this.data = raw ? JSON.parse(raw) : null;
    } catch (e) { this.data = null; }
    if (!this.data || !Array.isArray(this.data.users)) this.data = { users: [], pin: null, log: [] };
    return this.data;
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { console.warn('Auth save failed', e); } },

  hasAdmin() { return this.data.users.some(u => u.role === 'admin'); },
  byName(name) {
    const n = String(name || '').trim().toLowerCase();
    return this.data.users.find(u => u.username.toLowerCase() === n) || null;
  },
  byId(id) { return this.data.users.find(u => u.id === id) || null; },
  all() { return this.data.users.slice(); },

  validUsername(name) { return /^[\w.@-]{3,64}$/.test(name); },

  async createAdmin(username, password, pinDigits) {
    if (this.hasAdmin()) throw new Error('An admin already exists.');
    if (!this.validUsername(username)) throw new Error('Invalid username.');
    const cred = await AVCrypto.hashSecret(password);
    this.data.users.push({
      id: 'u-' + AVCrypto.randomHex(8),
      username, role: 'admin', cred, pwVersion: 1,
      gender: null, datasetSize: null, fullDataset: true,
      created: Date.now(), lastLogin: null
    });
    this.data.pin = await AVCrypto.hashSecret(pinDigits);
    this.save();
  },

  /* Standard accounts only — a second admin cannot be created. */
  async createStandard({ username, password, gender, datasetSize }) {
    username = String(username || '').trim();
    if (!this.validUsername(username)) throw new Error('Username: 3–64 chars, letters/digits/._@- only.');
    if (this.byName(username)) throw new Error('That username already exists.');
    if (String(password).length < 8) throw new Error('Password must be at least 8 characters.');
    if (gender !== 'male' && gender !== 'female') throw new Error('Pick a male or female dataset.');
    const size = Math.max(this.MIN_DATASET, Math.min(this.MAX_DATASET, parseInt(datasetSize, 10) || this.MIN_DATASET));
    const cred = await AVCrypto.hashSecret(password);
    const user = {
      id: 'u-' + AVCrypto.randomHex(8),
      username, role: 'standard', cred, pwVersion: 1,
      gender, datasetSize: size, fullDataset: false,
      created: Date.now(), lastLogin: null
    };
    this.data.users.push(user);
    this.audit('user.created', `${username} (${gender}, ${size} aliases)`);
    this.save();
    return user;
  },

  remove(id) {
    const u = this.byId(id);
    if (!u) return false;
    if (u.role === 'admin') throw new Error('The admin account cannot be deleted.');
    this.data.users = this.data.users.filter(x => x.id !== id);
    this.audit('user.deleted', u.username);
    this.save();
    // Their per-user vault data stays in localStorage under its own key;
    // admins can clear it from the dashboard if desired.
    return true;
  },

  async verifyPassword(user, password) {
    return AVCrypto.verifySecret(password, user.cred);
  },

  /* Password change bumps pwVersion → every existing session for that
   * user fails validation in Session.current() and is destroyed. */
  async setPassword(id, newPassword) {
    const u = this.byId(id);
    if (!u) throw new Error('No such user.');
    if (String(newPassword).length < 8) throw new Error('Password must be at least 8 characters.');
    u.cred = await AVCrypto.hashSecret(newPassword);
    u.pwVersion = (u.pwVersion || 1) + 1;
    this.audit('password.reset', u.username);
    this.save();
  },

  async verifyPin(pin) {
    if (!this.data.pin) return false;
    return AVCrypto.verifySecret(String(pin), this.data.pin);
  },

  setUserFlag(id, key, value) {
    const u = this.byId(id);
    if (!u || u.role === 'admin') return;
    if (key === 'fullDataset') u.fullDataset = !!value;
    if (key === 'gender' && (value === 'male' || value === 'female')) u.gender = value;
    if (key === 'datasetSize') u.datasetSize = Math.max(this.MIN_DATASET, Math.min(this.MAX_DATASET, parseInt(value, 10) || this.MIN_DATASET));
    this.audit('user.updated', `${u.username}: ${key} → ${value}`);
    this.save();
  },

  touchLogin(id) { const u = this.byId(id); if (u) { u.lastLogin = Date.now(); this.save(); } },

  audit(event, detail) {
    this.data.log.unshift({ t: Date.now(), event, detail: String(detail || '') });
    if (this.data.log.length > this.LOG_CAP) this.data.log.length = this.LOG_CAP;
    this.save();
  }
};
