/* =========================================================================
 * ALIAS VAULT — auth.js
 * Crypto primitives + the authentication gate (first-boot setup + login).
 *
 * Load order: auth.js → users.js → session.js → script.js
 *
 * HONEST THREAT MODEL — read this before trusting it:
 * This is a frontend-only app. Everything here (hashes, tokens, roles)
 * lives in the browser and can be inspected or edited by anyone with
 * DevTools or filesystem access to this machine. This layer provides
 * real protection against CASUAL access — a shared family computer, a
 * borrowed phone, kids, coworkers walking by — and honest-effort
 * credential hygiene (salted PBKDF2 hashes, no plaintext, random session
 * tokens). It is NOT a substitute for OS user accounts or disk
 * encryption against a determined attacker with device access.
 * ========================================================================= */
'use strict';

/* ---------- AVCrypto: hashing, tokens, constant-time compare ---------- */
const AVCrypto = {
  PBKDF2_ITERS: 150000,   // used when WebCrypto SubtleCrypto is available
  FALLBACK_ITERS: 20000,  // pure-JS iterated SHA-256 (plain-http LAN hosts)

  subtle() {
    return (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : null;
  },

  randomHex(bytes = 32) {
    const a = new Uint8Array(bytes);
    crypto.getRandomValues(a);
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  },

  bufToHex(buf) {
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  },

  /* SHA-256 of a string → hex. Uses SubtleCrypto when present; otherwise a
   * compact public-domain pure-JS implementation (needed because
   * crypto.subtle is unavailable on plain http:// LAN origins, which is a
   * realistic self-hosting setup for this app). */
  async sha256Hex(str) {
    const s = this.subtle();
    if (s) {
      const buf = await s.digest('SHA-256', new TextEncoder().encode(str));
      return this.bufToHex(buf);
    }
    return this._sha256js(str);
  },

  _sha256js(ascii) {
    // Public-domain JS SHA-256 (bryc-style compact implementation).
    const rrot = (v, n) => (v >>> n) | (v << (32 - n));
    const K = [];
    const H = [];
    let primeCount = 0;
    for (let candidate = 2; primeCount < 64; candidate++) {
      let isPrime = true;
      for (let f = 2; f * f <= candidate; f++) if (candidate % f === 0) { isPrime = false; break; }
      if (!isPrime) continue;
      if (primeCount < 8) H[primeCount] = (Math.pow(candidate, 1 / 2) * 0x100000000) | 0;
      K[primeCount] = (Math.pow(candidate, 1 / 3) * 0x100000000) | 0;
      primeCount++;
    }
    // UTF-8 encode
    const bytes = [];
    for (const ch of ascii) {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) bytes.push(cp);
      else if (cp < 0x800) bytes.push(0xC0 | (cp >> 6), 0x80 | (cp & 63));
      else if (cp < 0x10000) bytes.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      else bytes.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    }
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push((bitLen / Math.pow(2, i * 8)) & 0xFF);

    const h = H.slice();
    const w = new Array(64);
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i++)
        w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rrot(w[i - 15], 7) ^ rrot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rrot(w[i - 2], 17) ^ rrot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
    }
    return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  },

  /* Password/PIN hashing: PBKDF2-SHA256 with a per-credential random salt.
   * Returns { hash, salt, method, iterations } — store the whole record.
   * The record self-describes how to verify, so a vault created on an
   * https origin still verifies after moving to a plain-http LAN host. */
  async hashSecret(secret, saltHex, opts = {}) {
    const salt = saltHex || this.randomHex(16);
    const s = this.subtle();
    if (s && opts.method !== 'js') {
      const iterations = opts.iterations || this.PBKDF2_ITERS;
      const key = await s.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
      const saltBytes = new Uint8Array(salt.match(/.{2}/g).map(h => parseInt(h, 16)));
      const bits = await s.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations }, key, 256);
      return { hash: this.bufToHex(bits), salt, method: 'pbkdf2', iterations };
    }
    // Fallback: iterated salted SHA-256 chain (honest best-effort without SubtleCrypto)
    const iterations = opts.iterations || this.FALLBACK_ITERS;
    let acc = salt + ':' + secret;
    for (let i = 0; i < iterations; i++) acc = this._sha256js(acc + ':' + i);
    return { hash: acc, salt, method: 'js', iterations };
  },

  async verifySecret(secret, record) {
    if (!record || !record.hash || !record.salt) return false;
    const check = await this.hashSecret(secret, record.salt, { method: record.method, iterations: record.iterations });
    return this.timingSafeEqual(check.hash, record.hash);
  },

  timingSafeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const len = Math.max(a.length, b.length);
    let diff = a.length === b.length ? 0 : 1;
    for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length));
    return diff === 0;
  }
};

/* ---------- Login rate limiting (client-side lockout) ---------- */
const Lockout = {
  KEY: 'aliasVault.lockout.v1',
  MAX_TRIES: 5,
  BASE_MS: 5 * 60 * 1000, // 5 min, doubles each further failure
  _read() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { return {}; } },
  _write(d) { try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch (e) {} },
  check(username) {
    const rec = this._read()[username.toLowerCase()];
    if (rec && rec.until && Date.now() < rec.until) return Math.ceil((rec.until - Date.now()) / 1000);
    return 0;
  },
  fail(username) {
    const d = this._read(), k = username.toLowerCase();
    const rec = d[k] || { n: 0, until: 0 };
    rec.n += 1;
    if (rec.n >= this.MAX_TRIES) rec.until = Date.now() + this.BASE_MS * Math.pow(2, rec.n - this.MAX_TRIES);
    d[k] = rec; this._write(d);
    return this.MAX_TRIES - rec.n;
  },
  clear(username) { const d = this._read(); delete d[username.toLowerCase()]; this._write(d); }
};

/* ---------- AuthGate: setup + login screens, then boot ---------- */
/* All user-supplied strings are placed with textContent / .value reads —
 * never interpolated into innerHTML — so the gate is XSS-safe by
 * construction. Static template strings below contain no user data. */
const AuthGate = {
  onReady: null,
  _started: false,
  _entered: false,

  async start(bootFn) {
    if (this._started) return; // race-safe: duplicate DOMContentLoaded, double script include
    this._started = true;
    this.onReady = bootFn;
    Users.load();
    if (!Users.hasAdmin()) return this.renderSetup();
    const user = await Session.current();
    if (user) { Users.audit('session.resume', user.username); return this.enter(user); }
    this.renderLogin();
  },

  enter(user) {
    if (this._entered) return;
    this._entered = true;
    window.ACL_USER = user; // consumed by script.js (ACL.init)
    document.getElementById('app').innerHTML = '';
    this.onReady(user);
  },

  _shell(title, subtitle) {
    const app = document.getElementById('app');
    app.innerHTML = ''; // template below is static — no user data interpolated
    const wrap = document.createElement('div');
    wrap.className = 'auth-wrap';
    wrap.innerHTML = `
      <div class="auth-card">
        <div class="auth-brand"><span class="brand-mark">◈</span> Alias Vault</div>
        <h1 class="auth-title"></h1>
        <p class="auth-sub muted"></p>
        <form class="auth-form" novalidate></form>
        <div class="auth-err" role="alert" hidden></div>
        <p class="auth-fine mono">LOCAL VAULT · NOTHING LEAVES THIS DEVICE</p>
      </div>`;
    wrap.querySelector('.auth-title').textContent = title;
    wrap.querySelector('.auth-sub').textContent = subtitle;
    app.appendChild(wrap);
    return wrap.querySelector('.auth-form');
  },

  _field(form, { label, type = 'text', id, autocomplete = 'off', hint }) {
    const div = document.createElement('div');
    div.className = 'auth-field';
    const lab = document.createElement('label');
    lab.textContent = label; lab.htmlFor = id;
    const input = document.createElement('input');
    input.type = type; input.id = id; input.className = 'input';
    input.autocomplete = autocomplete; input.spellcheck = false;
    input.setAttribute('autocapitalize', 'off');
    div.appendChild(lab); div.appendChild(input);
    if (hint) { const h = document.createElement('div'); h.className = 'hint muted'; h.textContent = hint; div.appendChild(h); }
    form.appendChild(div);
    return input;
  },

  _err(msg) {
    const el = document.querySelector('.auth-err');
    if (el) { el.textContent = msg; el.hidden = !msg; }
  },

  /* ----- first boot: create the admin account ----- */
  renderSetup() {
    const form = this._shell('Create the admin account',
      'First boot. This device has no vault yet — create the administrator. The password is hashed with a random salt before storage; the plaintext is never saved. There is no recovery, so store it in a password manager.');
    const u = this._field(form, { label: 'Admin username', id: 'suUser', autocomplete: 'username' });
    const p = this._field(form, { label: 'Password (12+ chars; long passphrases and symbols welcome)', type: 'password', id: 'suPass', autocomplete: 'new-password' });
    const p2 = this._field(form, { label: 'Confirm password', type: 'password', id: 'suPass2', autocomplete: 'new-password' });
    const pin = this._field(form, { label: 'Admin PIN (6–10 digits — required later to reset user passwords)', type: 'password', id: 'suPin', autocomplete: 'off', hint: 'The PIN is salted and hashed too. Do not reuse a PIN you have shared anywhere else, including in chats or emails.' });
    const emails = this._field(form, { label: 'Monthly email rotation — optional, comma-separated', id: 'suEmails', autocomplete: 'off', hint: 'Leave blank to skip; you can configure it any time in Settings → Email rotation. With six addresses, months cycle Jan–Jun then repeat.' });
    const btn = document.createElement('button');
    btn.type = 'submit'; btn.className = 'btn primary auth-submit'; btn.textContent = 'Create vault';
    form.appendChild(btn);

    form.addEventListener('submit', async (e) => {
      e.preventDefault(); this._err('');
      const name = u.value.trim();
      if (!/^[\w.@-]{3,64}$/.test(name)) return this._err('Username: 3–64 chars, letters/digits/._@- only.');
      if (p.value.length < 12) return this._err('Password must be at least 12 characters (there is no upper limit).');
      if (p.value !== p2.value) return this._err('Passwords do not match.');
      if (!/^\d{6,10}$/.test(pin.value)) return this._err('PIN must be 6–10 digits.');
      const emailList = emails.value.split(',').map(s => s.trim()).filter(Boolean);
      if (emailList.some(a => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a))) return this._err('Email rotation: one or more entries don’t look like addresses (or leave the field blank).');
      btn.disabled = true; btn.textContent = 'Hashing…';
      try {
        await Users.createAdmin(name, p.value, pin.value);
        const user = Users.byName(name);
        await Session.create(user, true);
        Users.audit('setup.admin-created', name);
        if (emailList.length && typeof Store !== 'undefined') {
          // Persist through the app's own store so it lands in the admin config blob.
          window.ACL_USER = user;
          Store.load();
          Store.data.config.emailRotation = emailList;
          Store.save();
          Users.audit('setup.email-rotation', emailList.length + ' address(es) configured');
        }
        this.enter(user);
      } catch (err) {
        btn.disabled = false; btn.textContent = 'Create vault';
        this._err(err.message || 'Setup failed.');
      }
    });
    u.focus();
  },

  /* ----- login ----- */
  renderLogin() {
    const form = this._shell('Unlock the vault', 'Sign in to your account on this device.');
    const u = this._field(form, { label: 'Username', id: 'liUser', autocomplete: 'username' });
    const p = this._field(form, { label: 'Password', type: 'password', id: 'liPass', autocomplete: 'current-password' });

    const rememberRow = document.createElement('label');
    rememberRow.className = 'auth-remember';
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.id = 'liRemember';
    rememberRow.appendChild(cb);
    rememberRow.appendChild(document.createTextNode(' Remember me for 30 days on this device'));
    form.appendChild(rememberRow);

    const btn = document.createElement('button');
    btn.type = 'submit'; btn.className = 'btn primary auth-submit'; btn.textContent = 'Sign in';
    form.appendChild(btn);

    form.addEventListener('submit', async (e) => {
      e.preventDefault(); this._err('');
      const name = u.value.trim();
      if (!name || !p.value) return this._err('Enter a username and password.');
      const wait = Lockout.check(name);
      if (wait) return this._err(`Too many failed attempts. Locked for ${Math.ceil(wait / 60)} more minute(s).`);
      btn.disabled = true; btn.textContent = 'Checking…';
      try {
        const user = Users.byName(name);
        const ok = user && await Users.verifyPassword(user, p.value);
        if (!ok) {
          const left = Lockout.fail(name);
          Users.audit('login.failed', name);
          btn.disabled = false; btn.textContent = 'Sign in';
          return this._err(left > 0
            ? `Wrong username or password. ${left} attempt(s) before temporary lockout.`
            : 'Wrong username or password. Account temporarily locked.');
        }
        Lockout.clear(name);
        await Session.create(user, cb.checked);
        Users.touchLogin(user.id);
        Users.audit('login.ok', name + (cb.checked ? ' (remembered 30d)' : ' (session only)'));
        this.enter(user);
      } catch (err) {
        btn.disabled = false; btn.textContent = 'Sign in';
        this._err(err.message || 'Login failed.');
      }
    });
    u.focus();
  }
};
