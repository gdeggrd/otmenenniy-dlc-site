import crypto from 'node:crypto';
import os from 'node:os';
import { getStore } from '@netlify/blobs';

export const FUNPAY_URL = 'https://funpay.com/users/20461076/';
export const TELEGRAM_URL = 'https://t.me/otmenenniy1337';
export const SITE_NAME = 'oTmenenniyDLC';
export const DOWNLOAD_TITLE = 'oTmenenniyDLC-Setup-1.0.0.exe';
export const SESSION_DAYS = 30;
export const KEY_PURPOSES = ['sub', 'beta', 'reset'];
export const FOREVER = '9999-12-31T23:59:59.000Z';

const MAX_BODY = 128 * 1024;
const STORE_NAME = 'otd';

let injectedStore = null;

function dataStore() {
    if (injectedStore) return injectedStore;
    return getStore({ name: STORE_NAME, consistency: 'strong' });
}

export function __setStoreForTests(store) {
    injectedStore = store;
}

export function getDataStore() {
    return dataStore();
}

export const nowIso = () => new Date().toISOString();
export const daysFromNow = (n) => new Date(Date.now() + n * 86400000).toISOString();

export function json(status, payload, headers = {}) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...headers,
        },
    });
}

export function redirect(location, status = 302) {
    return new Response(null, {
        status,
        headers: {
            Location: location,
            'Cache-Control': 'no-store',
        },
    });
}

export function httpError(status, code) {
    const error = new Error(code);
    error.status = status;
    error.code = code;
    return error;
}

export async function readBody(req) {
    const declared = Number(req.headers.get('content-length') || 0);
    if (declared > MAX_BODY) throw httpError(413, 'body-too-large');
    const text = await req.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_BODY) throw httpError(413, 'body-too-large');
    if (!text.trim()) return {};
    try {
        return JSON.parse(text);
    } catch {
        throw httpError(400, 'bad-json');
    }
}

export function parseCookies(req) {
    const out = {};
    const raw = req.headers.get('cookie') || '';
    for (const part of raw.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
    return out;
}

export function sessionCookie(token) {
    const maxAge = SESSION_DAYS * 86400;
    return `otd_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}; Secure`;
}

export function clearSessionCookie() {
    return 'otd_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure';
}

export function clientIp(req) {
    return (req.headers.get('x-nf-client-connection-ip') || '').trim()
        || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
        || (req.headers.get('x-real-ip') || '').trim()
        || 'unknown';
}

export function sha256(value) {
    return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function normKey(value) {
    return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function prettyKey(value) {
    const raw = normKey(value);
    return raw.replace(/(.{4})/g, '$1-').replace(/-$/, '');
}

export function scryptHash(password, salt) {
    return crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64).toString('hex');
}

export function makeSalt() {
    return crypto.randomBytes(16).toString('hex');
}

export function safeEqual(a, b) {
    const ba = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
}

async function uidValue() {
    for (let i = 0; i < 50; i++) {
        const uid = String(1000 + crypto.randomInt(9000));
        const exists = await dataStore().getMetadata(`users/${uid}`, { consistency: 'strong' });
        if (!exists) return uid;
    }
    return String(Date.now()).slice(-5);
}

export async function getUserById(id) {
    if (!id) return null;
    return dataStore().get(`users/${id}`, { type: 'json', consistency: 'strong' });
}

export async function getUserByNickname(nickname) {
    const id = await dataStore().get(`nicknames/${nickname.toLowerCase()}`, {
        type: 'json',
        consistency: 'strong',
    });
    if (!id) return null;
    return getUserById(String(id));
}

export async function createUser(nickname, password) {
    const nickKey = `nicknames/${nickname.toLowerCase()}`;
    const uid = await uidValue();
    const claimed = await dataStore().setJSON(nickKey, uid, { onlyIfNew: true });
    if (!claimed.modified) {
        const error = new Error('nickname-taken');
        error.code = 'nickname-taken';
        throw error;
    }

    const salt = makeSalt();
    const user = {
        id: uid,
        uid,
        nickname,
        password_hash: scryptHash(password, salt),
        password_salt: salt,
        role: 'USER',
        created_at: nowIso(),
        subscription_until: null,
        hwid: null,
        hwid_changed_at: null,
        license_key: null,
        key_purpose: null,
        key_activated_at: null,
    };

    try {
        const created = await dataStore().setJSON(`users/${uid}`, user, { onlyIfNew: true });
        if (!created.modified) throw new Error('uid-collision');
    } catch (error) {
        await dataStore().delete(nickKey);
        throw error;
    }

    await audit(uid, 'register', nickname);
    return user;
}

export async function updateUser(id, patch) {
    for (let attempt = 0; attempt < 4; attempt++) {
        const entry = await dataStore().getWithMetadata(`users/${id}`, {
            type: 'json',
            consistency: 'strong',
        });
        if (!entry) return null;
        const updated = { ...entry.data, ...patch };
        const written = await dataStore().setJSON(`users/${id}`, updated, {
            onlyIfMatch: entry.etag,
        });
        if (written.modified) return updated;
    }
    throw new Error('user-update-conflict');
}

export async function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    const session = {
        token,
        user_id: userId,
        created_at: nowIso(),
        expires_at: daysFromNow(SESSION_DAYS),
    };
    await dataStore().setJSON(`sessions/${token}`, session);
    await dataStore().setJSON(`userSessions/${userId}/${token}`, token);
    return token;
}

export async function deleteSession(token) {
    if (!token) return;
    const session = await dataStore().get(`sessions/${token}`, {
        type: 'json',
        consistency: 'strong',
    });
    if (session) await dataStore().delete(`userSessions/${session.user_id}/${token}`);
    await dataStore().delete(`sessions/${token}`);
}

export async function deleteOtherSessions(userId, keepToken) {
    const listed = await dataStore().list({ prefix: `userSessions/${userId}/` });
    for (const blob of listed.blobs) {
        const token = blob.key.split('/').pop();
        if (token === keepToken) continue;
        await dataStore().delete(`sessions/${token}`);
        await dataStore().delete(blob.key);
    }
}

export async function getSessionUser(req) {
    const token = parseCookies(req).otd_session;
    if (!token) return null;
    const session = await dataStore().get(`sessions/${token}`, {
        type: 'json',
        consistency: 'strong',
    });
    if (!session) return null;
    if (new Date(session.expires_at).getTime() < Date.now()) {
        await deleteSession(token);
        return null;
    }
    const user = await getUserById(session.user_id);
    if (!user) {
        await deleteSession(token);
        return null;
    }
    return { ...user, token };
}

export async function audit(userId, action, detail) {
    try {
        await dataStore().setJSON(`audit/${Date.now()}-${crypto.randomBytes(4).toString('hex')}`, {
            user_id: userId || null,
            action,
            detail: detail || null,
            created_at: nowIso(),
        });
    } catch {
        /* audit must never break the request */
    }
}

export async function rateLimit(key, limit, windowMs) {
    const windowId = Math.floor(Date.now() / windowMs);
    const bucketKey = `rate/${sha256(`${key}|${windowId}`)}`;
    const current = await dataStore().get(bucketKey, { type: 'json', consistency: 'strong' });
    const count = current && typeof current.count === 'number' ? current.count : 0;
    if (count >= limit) return false;
    await dataStore().setJSON(bucketKey, { count: count + 1 });
    return true;
}

export async function keyAlreadyUsed(key) {
    const metadata = await dataStore().getMetadata(`keys/${sha256(normKey(key))}`, {
        consistency: 'strong',
    });
    return Boolean(metadata);
}

export async function markKeyUsed(key, purpose, userId) {
    const written = await dataStore().setJSON(`keys/${sha256(normKey(key))}`, {
        key,
        purpose,
        user_id: userId,
        used_at: nowIso(),
    }, { onlyIfNew: true });
    return written.modified;
}

export async function removeKeyUse(key) {
    await dataStore().delete(`keys/${sha256(normKey(key))}`);
}

export function publicUser(row) {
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
        licenseKeyMasked: row.license_key
            ? prettyKey(row.license_key).replace(/^(.{4}).*(.{4})$/, '$1-****-****-$2')
            : null,
        maskedPassword: '••••••••',
    };
}

/* ------------------------------------------------------------------ */
/* Licers                                                              */
/* ------------------------------------------------------------------ */

export function loadLicersConfig() {
    return {
        baseUrl: (process.env.LICERS_BASE_URL || 'https://licers.com').replace(/\/+$/, ''),
        productId: process.env.LICERS_PRODUCT_ID || '',
        productIdBeta: process.env.LICERS_PRODUCT_ID_BETA || 'a9dbe7dd-12a9-4ba6-958a-543bd0d281da',
        productIdReset: process.env.LICERS_PRODUCT_ID_RESET || '',
        publicKey: process.env.LICERS_PUBLIC_KEY || '',
        publicKeyBeta: process.env.LICERS_PUBLIC_KEY_BETA || '',
        apiKey: process.env.LICERS_API_KEY || '',
        betaPrefix: (process.env.OTD_BETA_KEY_PREFIX || '').toUpperCase(),
        resetPrefix: (process.env.OTD_RESET_KEY_PREFIX || '').toUpperCase(),
    };
}

function productForPurpose(cfg, purpose) {
    if (purpose === 'beta') return cfg.productIdBeta || cfg.productId;
    if (purpose === 'reset') return cfg.productIdReset || cfg.productId;
    return cfg.productId;
}

function publicKeyForPurpose(cfg, purpose) {
    if (purpose === 'beta') return cfg.publicKeyBeta || cfg.publicKey;
    return cfg.publicKey;
}

function spkiFromRawEd25519(raw) {
    if (raw.length === 32) {
        return Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]);
    }
    return raw;
}

function verifyLicerSignature(cfg, message, signatureB64, publicKey) {
    if (!publicKey) return true;
    try {
        const raw = Buffer.from(publicKey, 'base64');
        const key = crypto.createPublicKey({
            key: spkiFromRawEd25519(raw),
            format: 'der',
            type: 'spki',
        });
        return crypto.verify(
            null,
            Buffer.from(message, 'utf8'),
            key,
            Buffer.from(String(signatureB64 || ''), 'base64'),
        );
    } catch {
        return false;
    }
}

export async function validateLicense(key, hwid, purpose = 'sub') {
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
        const message = (jsonBody && jsonBody.error)
            || 'Ключ не найден, уже использован или привязан к другому ПК.';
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
    if (!verifyLicerSignature(cfg, message, jsonBody.signature, publicKeyForPurpose(cfg, purpose))) {
        return { ok: false, code: 'invalid', error: 'Подпись лицензии неверна.' };
    }
    return { ok: true, expiresAt, forever: !expiresAt, featuresB64 };
}
