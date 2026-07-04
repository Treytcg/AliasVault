/* =========================================================================
 * ALIAS VAULT — session.js
 * Login sessions. Depends on: auth.js (AVCrypto), users.js (Users).
 *
 * Model:
 *  - Raw token: 32 random bytes (crypto.getRandomValues), hex.
 *  - The stored RECORD holds only SHA-256(raw token) + userId + expiry +
 *    the user's pwVersion at issue time.
 *  - "Remember me": raw token in localStorage, 30-day expiry.
 *    Otherwise:     raw token in sessionStorage → dies with the tab.
 *  - Validation requires: hash(raw) === record.tokenHash, now < expires,
 *    user still exists, user.pwVersion === record.pwVersion.
 *    So changing a password invalidates every session for that user.
 * ========================================================================= */
'use strict';

const Session = {
  REC_KEY: 'aliasVault.session.v1',   // record (hash, expiry) — localStorage
  TOK_LOCAL: 'aliasVault.session.t',  // raw token when remembered — localStorage
  TOK_TAB: 'aliasVault.session.t',    // raw token when not — sessionStorage
  REMEMBER_MS: 30 * 24 * 60 * 60 * 1000, // 30 days
  TAB_MS: 12 * 60 * 60 * 1000,            // safety cap even for tab sessions

  async create(user, remember) {
    const raw = AVCrypto.randomHex(32);
    const tokenHash = await AVCrypto.sha256Hex(raw);
    const record = {
      userId: user.id,
      tokenHash,
      pwVersion: user.pwVersion || 1,
      remember: !!remember,
      created: Date.now(),
      expires: Date.now() + (remember ? this.REMEMBER_MS : this.TAB_MS)
    };
    try {
      localStorage.setItem(this.REC_KEY, JSON.stringify(record));
      if (remember) { localStorage.setItem(this.TOK_LOCAL, raw); sessionStorage.removeItem(this.TOK_TAB); }
      else { sessionStorage.setItem(this.TOK_TAB, raw); localStorage.removeItem(this.TOK_LOCAL); }
    } catch (e) { console.warn('Session save failed', e); }
    return record;
  },

  _record() {
    try { return JSON.parse(localStorage.getItem(this.REC_KEY)) || null; } catch (e) { return null; }
  },
  _rawToken(record) {
    return record && record.remember
      ? localStorage.getItem(this.TOK_LOCAL)
      : sessionStorage.getItem(this.TOK_TAB);
  },

  /* Returns the logged-in user, or null. Destroys invalid sessions. */
  async current() {
    const rec = this._record();
    if (!rec) return null;
    if (Date.now() >= rec.expires) { this.destroy(); return null; }
    const raw = this._rawToken(rec);
    if (!raw) { if (!rec.remember) return null; this.destroy(); return null; }
    const hash = await AVCrypto.sha256Hex(raw);
    if (!AVCrypto.timingSafeEqual(hash, rec.tokenHash)) { this.destroy(); return null; }
    const user = Users.byId(rec.userId);
    if (!user) { this.destroy(); return null; }
    if ((user.pwVersion || 1) !== rec.pwVersion) { this.destroy(); return null; } // invalidated by password change
    return user;
  },

  destroy() {
    try {
      localStorage.removeItem(this.REC_KEY);
      localStorage.removeItem(this.TOK_LOCAL);
      sessionStorage.removeItem(this.TOK_TAB);
    } catch (e) {}
  }
};
