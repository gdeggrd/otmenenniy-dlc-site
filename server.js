'use strict';

/**
 * oTmenenniyDLC — website backend.
 *
 * Zero external dependencies: Node >= 22 (built-in node:sqlite + fetch).
 * Run:  node --no-warnings server.js
 */

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = process.env.OTD_DB || path.join(DATA_DIR, 'site.db');
const PORT = Number(process.env.PORT || 8090);
const HOST = process.env.HOST || '0.0.0.0';

const FUNPAY_URL = 'https://funpay.com/users/20461076/';
const TELEGRAM_URL = 'https://t.me/otmenenniy1337';
const SITE_NAME = 'oTmenenniyDLC';
const DOWNLOAD_TITLE = 'oTmenenniyDLC-Setup-1.0.0.exe';
const SESSION_DAYS = 30;
const MAX_BODY = 128 * 1024;
const KEY_PURPOSES = ['sub', 'beta', 'reset'];
const FOREVER = '9999-12-31T23:59:59.000Z';

fs.mkdirSync(DATA_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/* Database                                                            */
/* ------------------------------------------------------------------ */

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT NOT NULL UNIQUE,
    nickname TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'USER',
    created_at TEXT NOT NULL,
    subscription_until TEXT,
    hwid TEXT,
    hwid_changed_at TEXT,
    license_key TEXT,
    key_activated_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS key_uses (
    key TEXT PRIMARY KEY,
    purpose TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    used_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_users_license ON users(license_key);
`);

// Lightweight migration for databases created by earlier versions.
const userColumns = db.prepare('PRAGMA table_info(users)').all().map((column) => column.name);
if (!userColumns.includes('key_purpose')) {
    db.exec('ALTER TABLE users ADD COLUMN key_purpose TEXT');
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const nowIso = () => new Date().toISOString();
const daysFromNow = (n) => new Date(Date.now() + n * 86400000).toISOString();

function json(res, status, payload, headers = {}) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...headers,
    });
    res.end(body);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_BODY) {
                reject(new Error('body-too-large'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            if (!chunks.length) return resolve({});
            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
            } catch {
                reject(new Error('bad-json'));
            }
        });
        req.on('error', reject);
    });
}

function parseCookies(req) {
    const out = {};
    const raw = req.headers.cookie || '';
    for (const part of raw.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
    return out;
}

function setSessionCookie(res, token) {
    const maxAge = SESSION_DAYS * 86400;
    const secure = process.env.OTD_SECURE_COOKIE === '1' ? '; Secure' : '';
    res.setHeader('Set-Cookie',
        `otd_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

function clearSessionCookie(res) {
    const secure = process.env.OTD_SECURE_COOKIE === '1' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `otd_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

function scryptHash(password, salt) {
    return crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64).toString('hex');
}

function makeSalt() {
    return crypto.randomBytes(16).toString('hex');
}

function safeEqual(a, b) {
    const ba = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
}

function uidValue() {
    for (let i = 0; i < 50; i++) {
        const uid = String(1000 + crypto.randomInt(9000));
        const row = db.prepare('SELECT 1 FROM users WHERE uid = ?').get(uid);
        if (!row) return uid;
    }
    return String(Date.now()).slice(-5);
}

function normKey(value) {
    return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function prettyKey(value) {
    const raw = normKey(value);
    return raw.replace(/(.{4})/g, '$1-').replace(/-$/, '');
}

/** Returns the existing use of a key (new key_uses table or legacy column). */
function keyAlreadyUsed(key) {
    const used = db.prepare('SELECT user_id, purpose FROM key_uses WHERE key = ?').get(key);
    if (used) return used;
    return db.prepare('SELECT id AS user_id, key_purpose AS purpose FROM users WHERE license_key = ?').get(key) || null;
}

/* ------------------------------------------------------------------ */
/* Sessions and users                                                  */
/* ------------------------------------------------------------------ */

function getSessionUser(req) {
    const token = parseCookies(req).otd_session;
    if (!token) return null;
    const row = db.prepare(`
        SELECT s.token, s.expires_at, u.*
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = ?
    `).get(token);
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < Date.now()) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        return null;
    }
    return row;
}

function publicUser(row) {
    if (!row) return null;
    const until = row.subscription_until;
    const forever = until && until.startsWith('9999');
    return {
        uid: row.uid,
        nickname: row.nickname,
        role: row.role,
        createdAt: row.created_at,
        subscriptionUntil: until || null,
        subscriptionForever: Boolean(forever),
        subscriptionActive: Boolean(until && (forever || new Date(until) > new Date())),
        hwid: row.hwid || null,
        hwidChangedAt: row.hwid_changed_at || null,
        hasKey: Boolean(row.license_key),
        keyPurpose: row.key_purpose || null,
        licenseKeyMasked: row.license_key ? prettyKey(row.license_key).replace(/^(.{4}).*(.{4})$/, '$1-****-****-$2') : null,
        maskedPassword: '••••••••',
    };
}

function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
        .run(token, userId, nowIso(), daysFromNow(SESSION_DAYS));
    return token;
}

function audit(userId, action, detail) {
    try {
        db.prepare('INSERT INTO audit (user_id, action, detail, created_at) VALUES (?, ?, ?, ?)')
            .run(userId || null, action, detail || null, nowIso());
    } catch { /* ignore audit errors */ }
}

/* ------------------------------------------------------------------ */
/* Simple in-memory rate limiter                                       */
/* ------------------------------------------------------------------ */

const buckets = new Map();

function rateLimit(key, limit, windowMs) {
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || now > bucket.reset) {
        bucket = { count: 0, reset: now + windowMs };
        buckets.set(key, bucket);
    }
    bucket.count += 1;
    return bucket.count <= limit;
}

function clientIp(req) {
    return (req.headers['x-forwarded-for'] || '').split(',')[0].trim()
        || req.socket.remoteAddress || 'unknown';
}

/* ------------------------------------------------------------------ */
/* Licers                                                              */
/* ------------------------------------------------------------------ */

function loadLicersConfig() {
    const cfg = {
        baseUrl: process.env.LICERS_BASE_URL || 'https://licers.com',
        productId: process.env.LICERS_PRODUCT_ID || '',
        productIdBeta: process.env.LICERS_PRODUCT_ID_BETA || '',
        productIdReset: process.env.LICERS_PRODUCT_ID_RESET || '',
        publicKey: process.env.LICERS_PUBLIC_KEY || '',
        apiKey: process.env.LICERS_API_KEY || '',
        betaPrefix: (process.env.OTD_BETA_KEY_PREFIX || '').toUpperCase(),
        resetPrefix: (process.env.OTD_RESET_KEY_PREFIX || '').toUpperCase(),
    };
    const candidates = [];
    if (process.env.APPDATA) {
        candidates.push(path.join(process.env.APPDATA, 'oTmenenniyDLCLoader', 'licers.properties'));
    }
    candidates.push(path.join(ROOT, 'licers.properties'));
    candidates.push(path.join(ROOT, '..', 'licers.properties'));
    for (const file of candidates) {
        try {
            if (!fs.existsSync(file)) continue;
            const text = fs.readFileSync(file, 'utf8');
            for (const line of text.split(/\r?\n/)) {
                const trimmed = line.trim();
                if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
                const idx = trimmed.indexOf('=');
                const key = trimmed.slice(0, idx).trim();
                const value = trimmed.slice(idx + 1).trim();
                if (key === 'baseUrl' && !process.env.LICERS_BASE_URL) cfg.baseUrl = value;
                if (key === 'productId' && !process.env.LICERS_PRODUCT_ID) cfg.productId = value;
                if (key === 'productIdBeta' && !process.env.LICERS_PRODUCT_ID_BETA) cfg.productIdBeta = value;
                if (key === 'productIdReset' && !process.env.LICERS_PRODUCT_ID_RESET) cfg.productIdReset = value;
                if (key === 'publicKey' && !process.env.LICERS_PUBLIC_KEY) cfg.publicKey = value;
                if (key === 'apiKey' && !process.env.LICERS_API_KEY) cfg.apiKey = value;
            }
        } catch { /* ignore broken config */ }
    }
    cfg.baseUrl = cfg.baseUrl.replace(/\/+$/, '');
    return cfg;
}

/** Which Licers product a key purpose belongs to (falls back to the main one). */
function productForPurpose(cfg, purpose) {
    if (purpose === 'beta') return cfg.productIdBeta || cfg.productId;
    if (purpose === 'reset') return cfg.productIdReset || cfg.productId;
    return cfg.productId;
}

function spkiFromRawEd25519(raw) {
    if (raw.length === 32) {
        return Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]);
    }
    return raw;
}

function verifyLicerSignature(cfg, message, signatureB64) {
    if (!cfg.publicKey) return true;
    try {
        const raw = Buffer.from(cfg.publicKey, 'base64');
        const key = crypto.createPublicKey({
            key: spkiFromRawEd25519(raw),
            format: 'der',
            type: 'spki',
        });
        return crypto.verify(null, Buffer.from(message, 'utf8'), key,
            Buffer.from(String(signatureB64 || ''), 'base64'));
    } catch {
        return false;
    }
}

async function validateLicense(key, hwid, purpose = 'sub') {
    const cfg = loadLicersConfig();
    const productId = productForPurpose(cfg, purpose);
    if (!productId) {
        return { ok: false, code: 'not-configured', error: 'Licers не настроен на сервере.' };
    }
    if (purpose === 'beta' && cfg.betaPrefix && !normKey(key).startsWith(cfg.betaPrefix)) {
        return { ok: false, code: 'invalid', error: 'Это не Beta-ключ.' };
    }
    if (purpose === 'reset' && cfg.resetPrefix && !normKey(key).startsWith(cfg.resetPrefix)) {
        return { ok: false, code: 'invalid', error: 'Это не ключ сброса HWID.' };
    }
    const nonce = crypto.randomBytes(16).toString('hex');
    const body = {
        key,
        hwid,
        nonce,
        device_name: os.hostname(),
        platform: `${process.platform} web`,
    };
    let response;
    try {
        response = await fetch(`${cfg.baseUrl}/api/v1/validate`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'User-Agent': 'oTmenenniyDLC-Site/1.0',
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(15000),
        });
    } catch {
        return { ok: false, code: 'offline', error: 'Сервер лицензий недоступен. Попробуйте позже.' };
    }
    if (response.status >= 500) {
        return { ok: false, code: 'offline', error: 'Сервер лицензий недоступен. Попробуйте позже.' };
    }
    let jsonBody = null;
    try {
        jsonBody = await response.json();
    } catch {
        return { ok: false, code: 'invalid', error: 'Некорректный ответ сервера лицензий.' };
    }
    if (!jsonBody || !jsonBody.valid) {
        const message = (jsonBody && jsonBody.error) || 'Ключ не найден, уже использован или привязан к другому ПК.';
        return { ok: false, code: 'invalid', error: message };
    }
    if (jsonBody.nonce !== nonce) {
        return { ok: false, code: 'invalid', error: 'Повторный ответ сервера лицензий.' };
    }
    if (jsonBody.product_id !== productId) {
        return { ok: false, code: 'invalid', error: 'Ключ выдан для другого продукта.' };
    }
    const expiresAt = jsonBody.expires_at || null;
    const featuresB64 = jsonBody.features_b64 || '';
    const message = `pylicense.v2|${jsonBody.product_id}|${hwid}|`
        + `${expiresAt == null ? '' : expiresAt}|${jsonBody.nonce}|${jsonBody.issued_at}|${featuresB64}`;
    if (!verifyLicerSignature(cfg, message, jsonBody.signature)) {
        return { ok: false, code: 'invalid', error: 'Подпись лицензии неверна.' };
    }
    return { ok: true, expiresAt, forever: !expiresAt, featuresB64 };
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, url) {
    const route = `${req.method} ${url.pathname}`;
    const ip = clientIp(req);

    if (route === 'GET /api/health') {
        return json(res, 200, { ok: true, time: nowIso() });
    }

    if (route === 'GET /api/config') {
        const licers = loadLicersConfig();
        return json(res, 200, {
            funpayUrl: FUNPAY_URL,
            telegramUrl: TELEGRAM_URL,
            siteName: SITE_NAME,
            downloadTitle: DOWNLOAD_TITLE,
            licersConfigured: Boolean(licers.productId),
            keyProducts: {
                sub: Boolean(licers.productId),
                beta: Boolean(licers.productIdBeta),
                reset: Boolean(licers.productIdReset),
            },
        });
    }

    if (route === 'POST /api/register') {
        if (!rateLimit(`reg:${ip}`, 8, 10 * 60 * 1000)) {
            return json(res, 429, { error: 'Слишком много попыток. Подождите немного.' });
        }
        const body = await readBody(req);
        const nickname = String(body.nickname || '').trim();
        const password = String(body.password || '');
        const confirm = String(body.confirm || '');
        if (!/^[A-Za-z0-9_]{3,16}$/.test(nickname)) {
            return json(res, 400, { error: 'Никнейм: 3–16 символов, латиница, цифры или _.' });
        }
        if (password.length < 6) {
            return json(res, 400, { error: 'Пароль должен содержать минимум 6 символов.' });
        }
        if (password !== confirm) {
            return json(res, 400, { error: 'Пароли не совпадают.' });
        }
        if (db.prepare('SELECT 1 FROM users WHERE nickname = ? COLLATE NOCASE').get(nickname)) {
            return json(res, 409, { error: 'Этот никнейм уже занят.' });
        }
        const salt = makeSalt();
        const hash = scryptHash(password, salt);
        let uid = uidValue();
        try {
            db.prepare(`
                INSERT INTO users (uid, nickname, password_hash, password_salt, role, created_at, hwid)
                VALUES (?, ?, ?, ?, 'USER', ?, NULL)
            `).run(uid, nickname, hash, salt, nowIso());
        } catch {
            return json(res, 409, { error: 'Не удалось создать аккаунт. Попробуйте другой никнейм.' });
        }
        audit(null, 'register', nickname);
        return json(res, 201, {
            ok: true,
            message: 'Аккаунт создан. Теперь войдите с этим никнеймом и паролем.',
        });
    }

    if (route === 'POST /api/login') {
        if (!rateLimit(`login:${ip}`, 15, 10 * 60 * 1000)) {
            return json(res, 429, { error: 'Слишком много попыток входа. Подождите 10 минут.' });
        }
        const body = await readBody(req);
        const nickname = String(body.nickname || '').trim();
        const password = String(body.password || '');
        const row = db.prepare('SELECT * FROM users WHERE nickname = ? COLLATE NOCASE').get(nickname);
        if (!row || !safeEqual(scryptHash(password, row.password_salt), row.password_hash)) {
            return json(res, 401, { error: 'Неверный никнейм или пароль.' });
        }
        const token = createSession(row.id);
        setSessionCookie(res, token);
        audit(row.id, 'login', null);
        return json(res, 200, { ok: true, user: publicUser(row) });
    }

    if (route === 'POST /api/logout') {
        const token = parseCookies(req).otd_session;
        if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        clearSessionCookie(res);
        return json(res, 200, { ok: true });
    }

    if (route === 'GET /api/me') {
        const user = getSessionUser(req);
        return json(res, 200, { user: user ? publicUser(user) : null });
    }

    if (route === 'POST /api/activate') {
        const user = getSessionUser(req);
        if (!user) return json(res, 401, { error: 'Требуется вход.' });
        if (!rateLimit(`act:${user.id}`, 10, 10 * 60 * 1000)) {
            return json(res, 429, { error: 'Слишком много попыток активации. Подождите.' });
        }
        const body = await readBody(req);
        let purpose = String(body.purpose || 'sub').toLowerCase();
        if (!KEY_PURPOSES.includes(purpose) || purpose === 'reset') purpose = 'sub';
        const key = normKey(body.key);
        if (key.length < 12) {
            return json(res, 400, { error: 'Введите корректный ключ активации.' });
        }
        const requestKey = prettyKey(key);
        const hwid = String(body.hwid || user.hwid || '').trim();
        if (!hwid) {
            return json(res, 400, { error: 'Сначала укажите HWID устройства.' });
        }
        if (keyAlreadyUsed(key)) {
            return json(res, 409, { error: 'Этот ключ уже использован.' });
        }
        const result = await validateLicense(requestKey, hwid, purpose);
        if (!result.ok) {
            return json(res, 422, { error: result.error, code: result.code });
        }
        let until = result.forever ? FOREVER : result.expiresAt;
        if (user.subscription_until) {
            if (String(user.subscription_until).startsWith('9999')) until = FOREVER;
            else if (new Date(user.subscription_until) > new Date(until)) until = user.subscription_until;
        }
        const isBeta = purpose === 'beta'
            || String(user.role || '').toUpperCase() === 'BETA';
        const role = isBeta ? 'BETA' : 'USER';
        db.prepare(`
            UPDATE users
            SET license_key = ?, key_purpose = ?, key_activated_at = ?,
                subscription_until = ?, role = ?, hwid = ?
            WHERE id = ?
        `).run(key, purpose, nowIso(), until, role, hwid, user.id);
        db.prepare('INSERT INTO key_uses (key, purpose, user_id, used_at) VALUES (?, ?, ?, ?)')
            .run(key, purpose, user.id, nowIso());
        audit(user.id, `activate-${purpose}`, key.slice(-4));
        const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
        const message = purpose === 'beta'
            ? 'Beta-ключ активирован.'
            : result.forever ? 'Ключ активирован. Подписка навсегда.' : 'Ключ активирован.';
        return json(res, 200, { ok: true, message, user: publicUser(updated) });
    }

    if (route === 'POST /api/hwid') {
        const user = getSessionUser(req);
        if (!user) return json(res, 401, { error: 'Требуется вход.' });
        const body = await readBody(req);
        const hwid = String(body.hwid || '').trim();
        if (!/^[A-Za-z0-9\-]{8,64}$/.test(hwid)) {
            return json(res, 400, { error: 'Некорректный HWID.' });
        }
        db.prepare('UPDATE users SET hwid = ? WHERE id = ?').run(hwid, user.id);
        audit(user.id, 'set-hwid', null);
        const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
        return json(res, 200, { ok: true, user: publicUser(updated) });
    }

    if (route === 'POST /api/hwid/reset') {
        const user = getSessionUser(req);
        if (!user) return json(res, 401, { error: 'Требуется вход.' });
        if (!rateLimit(`hwid:${user.id}`, 8, 60 * 60 * 1000)) {
            return json(res, 429, { error: 'Слишком много попыток. Попробуйте позже.' });
        }
        const body = await readBody(req);
        const key = normKey(body.key);
        if (key.length < 12) {
            return json(res, 400, { error: 'Введите ключ сброса HWID.' });
        }
        if (keyAlreadyUsed(key)) {
            return json(res, 409, { error: 'Этот ключ уже использован.' });
        }
        const hwid = String(body.hwid || user.hwid || 'site').trim();
        const result = await validateLicense(prettyKey(key), hwid, 'reset');
        if (!result.ok) {
            return json(res, 422, { error: result.error, code: result.code });
        }
        db.prepare('INSERT INTO key_uses (key, purpose, user_id, used_at) VALUES (?, ?, ?, ?)')
            .run(key, 'reset', user.id, nowIso());
        db.prepare('UPDATE users SET hwid = NULL, hwid_changed_at = ? WHERE id = ?')
            .run(nowIso(), user.id);
        audit(user.id, 'reset-hwid', key.slice(-4));
        const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
        return json(res, 200, {
            ok: true,
            message: 'HWID сброшен. Укажите HWID нового устройства.',
            user: publicUser(updated),
        });
    }

    if (route === 'POST /api/password') {
        const user = getSessionUser(req);
        if (!user) return json(res, 401, { error: 'Требуется вход.' });
        if (!rateLimit(`pwd:${user.id}`, 8, 10 * 60 * 1000)) {
            return json(res, 429, { error: 'Слишком много попыток. Подождите.' });
        }
        const body = await readBody(req);
        const current = String(body.current || '');
        const next = String(body.next || '');
        if (!safeEqual(scryptHash(current, user.password_salt), user.password_hash)) {
            return json(res, 400, { error: 'Текущий пароль неверен.' });
        }
        if (next.length < 6) {
            return json(res, 400, { error: 'Новый пароль должен содержать минимум 6 символов.' });
        }
        const salt = makeSalt();
        db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
            .run(scryptHash(next, salt), salt, user.id);
        db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?')
            .run(user.id, user.token);
        audit(user.id, 'change-password', null);
        return json(res, 200, { ok: true, message: 'Пароль изменён.' });
    }

    return json(res, 404, { error: 'Не найдено.' });
}

/* ------------------------------------------------------------------ */
/* Downloads and static files                                          */
/* ------------------------------------------------------------------ */

function downloadCandidates() {
    const list = [];
    if (process.env.LOADER_FILE) list.push(process.env.LOADER_FILE);
    list.push(path.join(ROOT, '..', 'release', DOWNLOAD_TITLE));
    list.push(path.join(ROOT, '..', 'release', 'oTmenenniyDLC-Setup-1.0.0.exe'));
    list.push(path.join(PUBLIC_DIR, 'downloads', DOWNLOAD_TITLE));
    return list;
}

async function handleDownload(req, res) {
    // The loader is only for signed-in users; otherwise send them to log in.
    const account = getSessionUser(req);
    if (!account) {
        res.writeHead(302, { Location: '/#/login' });
        res.end();
        return;
    }
    const file = downloadCandidates().find((candidate) => {
        try { return fs.statSync(candidate).isFile(); } catch { return false; }
    });
    if (!file) {
        return json(res, 404, {
            error: 'Файл лоадера не найден на сервере. Положите установщик в папку release.',
        });
    }
    const stat = fs.statSync(file);
    res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': stat.size,
        'Content-Disposition': `attachment; filename="${DOWNLOAD_TITLE}"`,
        'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
}

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8',
};

async function serveStatic(req, res, url) {
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!filePath.startsWith(PUBLIC_DIR)) {
        return json(res, 403, { error: 'Forbidden' });
    }
    try {
        const stat = await fsp.stat(filePath);
        if (stat.isDirectory()) throw new Error('dir');
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Content-Length': stat.size,
            'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        });
        fs.createReadStream(filePath).pipe(res);
    } catch {
        // SPA fallback for hash routing is not needed, but keep index for unknown paths.
        if (!path.extname(rel)) {
            res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
            fs.createReadStream(path.join(PUBLIC_DIR, 'index.html')).pipe(res);
            return;
        }
        json(res, 404, { error: 'Not found' });
    }
}

/* ------------------------------------------------------------------ */
/* Server                                                              */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
    const started = Date.now();
    let url;
    try {
        url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    } catch {
        return json(res, 400, { error: 'Bad request' });
    }

    try {
        if (url.pathname.startsWith('/api/')) {
            await handleApi(req, res, url);
        } else if (url.pathname === '/download' || url.pathname === '/api/download') {
            await handleDownload(req, res);
        } else {
            await serveStatic(req, res, url);
        }
    } catch (error) {
        if (error && error.message === 'body-too-large') {
            return json(res, 413, { error: 'Слишком большой запрос.' });
        }
        if (error && error.message === 'bad-json') {
            return json(res, 400, { error: 'Некорректный JSON.' });
        }
        console.error(`[${req.method}] ${url.pathname} failed:`, error);
        if (!res.headersSent) json(res, 500, { error: 'Внутренняя ошибка сервера.' });
    } finally {
        if (process.env.OTD_LOG !== '0') {
            console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - started}ms`);
        }
    }
});

server.listen(PORT, HOST, () => {
    console.log(`\n  ${SITE_NAME} site`);
    console.log(`  http://localhost:${PORT}`);
    console.log(`  database: ${DB_PATH}`);
    const cfg = loadLicersConfig();
    console.log(`  licers: ${cfg.productId ? 'configured' : 'NOT configured'} (${cfg.baseUrl})`);
    console.log('');
});

process.on('SIGINT', () => {
    try { db.close(); } catch { /* ignore */ }
    process.exit(0);
});
