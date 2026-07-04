# ◈ Alias Vault

**A 100% offline, deterministic, multi-user fictional-identity file cabinet.**

Every calendar day maps *permanently* to one male and one female fictional persona out of a fixed set of **100,000 people**. The alias you used at the coffee shop in March is still there — identical — years later.

No servers. No accounts in the cloud. No CDNs. No fonts fetched. No analytics. No network requests of any kind. Open `index.html` and it works.

---

## Features

- **Today's Alias** — a daily dossier card with mood, motivation, quote, activity, conversation starter, and more, deterministic per day, with a male/female toggle.
- **Permanent calendar mapping** — all 365 days (plus optional Feb 29), each with a fixed male and female alias.
- **100,000-person virtual dataset** — each persona has 70+ fields: biography, personality summary, strengths/weaknesses/goals/fears, favorites across food, travel, music, and more. Nothing is stored: every persona is a pure function of `(seed, id)`, so the whole project is under 1 MB.
- **Instant fuzzy search** — names, birthdays, occupations, cities, IDs, with `field:value` filters like `occupation:nurse state:ohio year:1978 tag:groceries`.
- **Tags, notes, favorites** — the memory layer: tag the alias you used at a store, write Markdown notes, star and pin.
- **Monthly email rotation (optional)** — display a rotating alias email on the Home card, cycling by calendar month from a list you configure. Local clock only.
- **Multi-user with roles** — one admin (full dataset, email system, user management) plus standard accounts limited to a deterministic 366–1000-alias, single-gender slice.
- **Local authentication** — first-run setup wizard, salted PBKDF2 password hashing via the Web Crypto API, session tokens with expiry, "Remember me," login rate-limiting, PIN-gated admin password resets, and a local audit log. (Read the [Security Model](#security-model) for the honest threat model.)
- **Statistics, Places suggestions, printable dossier cards, dark/light themes, six accent colors, keyboard shortcuts, mobile-responsive layout.**

## Installation

There is no build step and there are no dependencies.

```bash
git clone https://github.com/<you>/alias-vault.git
cd alias-vault
```

Then either:

- **Open `index.html` directly** — everything works over `file://` because the app makes zero network requests, or
- **Serve it statically:**

```bash
python3 -m http.server 8080     # or: npx serve .
```

For permanent hosting, copy the folder to any static web server:

**Nginx**
```nginx
server {
    listen 80;
    server_name alias.example.lan;
    root /var/www/alias-vault;
    index index.html;
    location / { try_files $uri $uri/ =404; }
}
```

**Caddy**
```caddy
alias.example.lan {
    root * /srv/alias-vault
    file_server
}
```

**Apache** — standard `DocumentRoot` pointing at the folder; no rewrites needed.

**GitHub Pages** — Settings → Pages → deploy from branch. Works as-is (no build step). Note that anyone who can reach the URL can create their own vault in *their* browser; your data never leaves *your* browser.

> **Note:** user data lives in the browser's `localStorage`, scoped per origin. If you move between `file://` and a server URL, use **Settings → Export/Import** to carry your data over.

## First-Time Setup

On first launch, a setup wizard runs before anything else:

1. **Create the administrator account** — choose a username.
2. **Create the administrator password** — minimum 12 characters, no maximum; long passphrases with symbols are encouraged. It is salted and hashed before storage; plaintext is never written anywhere.
3. **Create the administrator PIN** — 6–10 digits, required later for resetting user passwords from the admin dashboard. Hashed like a password.
4. **Configure the monthly email rotation (optional)** — enter a comma-separated list of alias email addresses you own, or leave it blank to skip. You can configure or change it any time in **Settings → Email rotation**.

There is deliberately **no default account and no recovery mechanism**. Store your credentials in a password manager. (If you are truly locked out, deleting the `aliasVault.auth.v1` key from the browser's localStorage resets the auth layer — which is also a demonstration of the threat model below.)

## Security Model

**Read this before trusting the lock icon in your head.**

Alias Vault is a frontend-only application. Every hash, token, and role flag lives in your browser's localStorage and can be inspected or edited by anyone with DevTools or filesystem access to the machine. The authentication layer provides:

- **Real protection against casual access** — a shared family computer, a borrowed phone, coworkers walking past.
- **Real credential hygiene** — passwords and the PIN are hashed with PBKDF2-SHA256 (150,000 iterations) and a random per-credential salt via the Web Crypto API. Plaintext secrets are never stored. On plain-`http://` LAN origins where browsers disable `crypto.subtle`, a pure-JS iterated SHA-256 fallback (20,000 salted rounds) is used; every credential records its own method and iteration count, so vaults survive moving between origins.
- **Session security** — 32-byte random tokens from `crypto.getRandomValues`; storage holds only the SHA-256 of the token plus user id, expiry, and password version. "Remember me" sessions last 30 days; otherwise the token lives in `sessionStorage` and dies with the tab. Changing any password invalidates all of that user's sessions.
- **Rate limiting** — five failed logins lock the account for five minutes, doubling with each further failure.
- **A local audit log** — logins, failures, resets, and account changes (last 300 events, admin-viewable and clearable).

It is **not** protection against a determined attacker with access to your device or its disk. For that layer, use operating-system accounts and full-disk encryption. The app says this honestly in its own Admin panel rather than performing security it doesn't have.

Additional hardening: no `eval` or dynamic code execution, no external scripts, all user-supplied strings escaped or set via `textContent`, JSON parsing wrapped defensively, and strict separation between the data layer (`Store`, `Users`, `Session`) and rendering.

## Configuration

Defaults live in `DEFAULT_CONFIG` in `script.js` (mirrored in `config.json` for reference); live values persist per-browser via the app's own storage:

| Key | Default | Meaning |
|---|---|---|
| `seed` | `alias-vault-2026` | Single source of truth for the entire dataset and calendar mapping |
| `datasetSize` | `100000` | 50k male (IDs 1–50000) + 50k female (50001–100000) |
| `birthYearMin/Max` | `1946 / 2004` | Persona birth-year range |
| `includeLeapDay` | `true` | Whether Feb 29 gets its own permanent pair |
| `emailRotation` | `[]` (unconfigured) | Monthly rotating alias email list |

**Seed:** changing it (Settings → Dataset & Seed, admin only) atomically regenerates all 100,000 personas and the full date mapping. Deterministic means reversible: re-entering an old seed restores its exact dataset.

**Email rotation:** month *m* shows `list[(m − 1) % list.length]`. With six addresses, January–June map in order and July–December repeat the cycle. Configure during setup or in Settings; local system clock only. Use placeholder-style examples (`email1@example.com` … `email6@example.com`) only for testing — configure addresses you actually own for real use.

**Accounts:** the admin creates standard users from the Admin tab: username, password, gender dataset, and slice size (366–1000). Each standard account's slice always includes the 366 daily calendar aliases of its gender, topped up deterministically — so every user's calendar is fully populated and consistent with the admin's universe.

## Customization

- **Themes & accents:** add a color to the `ACCENTS` object in `script.js`; the Settings button appears automatically. All visual tokens are CSS custom properties at the top of `style.css`.
- **Data pools:** widen the name/occupation/city pools in the `DATA` object. ⚠ Pool edits change what existing IDs generate — treat like a seed change.
- **New profile fields:** the generator is append-only by design. Add a pool to `DATA`, add **one draw at the very end** of the extended draws in `generateAlias()`, and add a row to `FIELD_GROUPS`. Existing aliases keep every existing value; only the new field appears.
- **Places:** import your own local-attractions dataset (Settings → Data) as `{"Your Town": ["Place one", "Place two"]}` to localize recommendations.

## Architecture (for contributors)

- **Virtual dataset:** `hash(seed + id)` seeds a per-alias `mulberry32` PRNG stream (via `xmur3`), so generation is order-independent and the "database" weighs nothing. Draw order is the determinism contract — new fields append at the end.
- **Pure date mapping:** `mappingFor(month, day, seed)`; `mapping.json` ships the default-seed table for auditing, but the app always computes live (which is why `file://` works).
- **Modules:** `auth.js` (crypto + gate) → `users.js` (accounts, roles, PIN, audit) → `session.js` (tokens) → `script.js` (data pools, generator, store, search index, UI). Plain scripts, shared globals, no bundler.
- **Search:** background idle-time index build (compact pipe-delimited strings), substring + ordered-subsequence fuzzy matching, field filters. Standard users' indexes cover only their slice.
- **UI:** hash router, two delegated listeners on `<body>`, template rendering with a strict `esc()` discipline for user data.

## Privacy

- **Everything is local.** The app makes zero network requests — no telemetry, no fonts, no CDNs, no analytics. You can verify this in the network tab or by running it with networking disabled.
- **Your data is yours.** Tags, notes, favorites, accounts, and settings live in your browser's localStorage. Export and backup files are plain JSON you control.
- **Never commit personal data.** App exports/backups contain your seed, tags, notes, and email addresses; the included `.gitignore` excludes common export filenames, but check before committing.
- All generated personas are fictional. Any resemblance to real individuals is coincidental.

## Disclaimer

Alias Vault is a **privacy and organization tool for low-stakes situations** where a casual alias is socially acceptable: a name for the coffee cup, a store rewards account, a travel persona, a person-of-the-day.

**Never** use aliases for fraud, identity theft, impersonation for gain, or anywhere accuracy is required or legally expected — legal, banking, employment, medical, insurance, government, or law-enforcement contexts. The software is provided as-is, without warranty of any kind; see [LICENSE](LICENSE). You are responsible for how you use it.

## Contributing

Contributions are welcome. Ground rules:

1. **No dependencies, no build step.** Vanilla HTML/CSS/JS only; the project must keep working by opening `index.html`.
2. **Never break determinism.** New profile fields append to the end of the draw order; changes to data pools or draw order are breaking changes and need to be flagged as such.
3. **No network requests.** Ever. PRs introducing fetches, CDNs, or telemetry will be declined.
4. **Escape everything.** User-supplied strings go through `esc()` or `textContent`.
5. Keep the honest security posture: don't add features that *imply* stronger protection than a frontend-only app can provide.

Open an issue first for anything architectural. For bugs, a minimal reproduction (browser + steps) is enough.

## License

[MIT](LICENSE). Do anything you like; no warranty.

Cryptographic primitives: `mulberry32` / `xmur3` PRNG and the fallback SHA-256 are public-domain algorithms. Everything else is hand-rolled, by design.
