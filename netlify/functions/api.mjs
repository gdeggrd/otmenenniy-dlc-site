import {
    FUNPAY_URL,
    SITE_NAME,
    TELEGRAM_URL,
    DOWNLOAD_TITLE,
    FOREVER,
    KEY_PURPOSES,
    audit,
    clearSessionCookie,
    clientIp,
    createSession,
    createUser,
    deleteOtherSessions,
    deleteSession,
    getUserByNickname,
    getSessionUser,
    json,
    keyAlreadyUsed,
    loadLicersConfig,
    makeSalt,
    markKeyUsed,
    normKey,
    parseCookies,
    prettyKey,
    publicUser,
    rateLimit,
    readBody,
    redirect,
    removeKeyUse,
    safeEqual,
    scryptHash,
    sessionCookie,
    updateUser,
    validateLicense,
} from '../lib/core.mjs';

function apiPath(url) {
    let path = url.pathname;
    if (path.startsWith('/.netlify/functions/api')) {
        path = path.slice('/.netlify/functions/api'.length);
    }
    if (!path.startsWith('/api')) {
        path = `/api${path.startsWith('/') ? path : `/${path}`}`;
    }
    return path;
}

export default async function handler(req) {
    const url = new URL(req.url);
    const path = apiPath(url);
    const route = `${req.method} ${path}`;
    const ip = clientIp(req);

    try {
        if (route === 'GET /api/health') {
            return json(200, { ok: true, time: new Date().toISOString() });
        }

        if (route === 'GET /api/config') {
            const licers = loadLicersConfig();
            return json(200, {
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
            if (!await rateLimit(`reg:${ip}`, 8, 10 * 60 * 1000)) {
                return json(429, { error: 'Слишком много попыток. Подождите немного.' });
            }

            const body = await readBody(req);
            const nickname = String(body.nickname || '').trim();
            const password = String(body.password || '');
            const confirm = String(body.confirm || '');

            if (!/^[A-Za-z0-9_]{3,16}$/.test(nickname)) {
                return json(400, { error: 'Никнейм: 3–16 символов, латиница, цифры или _.' });
            }
            if (password.length < 6) {
                return json(400, { error: 'Пароль должен содержать минимум 6 символов.' });
            }
            if (password !== confirm) {
                return json(400, { error: 'Пароли не совпадают.' });
            }
            if (await getUserByNickname(nickname)) {
                return json(409, { error: 'Этот никнейм уже занят.' });
            }

            try {
                await createUser(nickname, password);
            } catch (error) {
                if (error && error.code === 'nickname-taken') {
                    return json(409, { error: 'Этот никнейм уже занят.' });
                }
                console.error('register failed:', error);
                return json(409, { error: 'Не удалось создать аккаунт. Попробуйте другой никнейм.' });
            }

            return json(201, {
                ok: true,
                message: 'Аккаунт создан. Теперь войдите с этим никнеймом и паролем.',
            });
        }

        if (route === 'POST /api/login') {
            if (!await rateLimit(`login:${ip}`, 15, 10 * 60 * 1000)) {
                return json(429, { error: 'Слишком много попыток входа. Подождите 10 минут.' });
            }

            const body = await readBody(req);
            const nickname = String(body.nickname || '').trim();
            const password = String(body.password || '');
            const user = await getUserByNickname(nickname);

            if (!user || !safeEqual(scryptHash(password, user.password_salt), user.password_hash)) {
                return json(401, { error: 'Неверный никнейм или пароль.' });
            }

            const token = await createSession(user.id);
            await audit(user.id, 'login', null);
            return json(200, { ok: true, user: publicUser(user) }, {
                'Set-Cookie': sessionCookie(token),
            });
        }

        if (route === 'POST /api/logout') {
            const token = parseCookies(req).otd_session;
            if (token) await deleteSession(token);
            return json(200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
        }

        if (route === 'GET /api/me') {
            const user = await getSessionUser(req);
            return json(200, { user: user ? publicUser(user) : null });
        }

        if (route === 'POST /api/activate') {
            const user = await getSessionUser(req);
            if (!user) return json(401, { error: 'Требуется вход.' });
            if (!await rateLimit(`act:${user.id}`, 10, 10 * 60 * 1000)) {
                return json(429, { error: 'Слишком много попыток активации. Подождите.' });
            }

            const body = await readBody(req);
            let purpose = String(body.purpose || 'sub').toLowerCase();
            if (!KEY_PURPOSES.includes(purpose) || purpose === 'reset') purpose = 'sub';

            const key = normKey(body.key);
            if (key.length < 12) {
                return json(400, { error: 'Введите корректный ключ активации.' });
            }

            const hwid = String(body.hwid || user.hwid || '').trim();
            if (!hwid) {
                return json(400, { error: 'Сначала укажите HWID устройства.' });
            }
            if (await keyAlreadyUsed(key)) {
                return json(409, { error: 'Этот ключ уже использован.' });
            }

            const result = await validateLicense(prettyKey(key), hwid, purpose);
            if (!result.ok) {
                return json(422, { error: result.error, code: result.code });
            }

            let until = result.forever ? FOREVER : result.expiresAt;
            if (user.subscription_until) {
                if (String(user.subscription_until).startsWith('9999')) until = FOREVER;
                else if (new Date(user.subscription_until) > new Date(until)) until = user.subscription_until;
            }

            const isBeta = purpose === 'beta' || String(user.role || '').toUpperCase() === 'BETA';
            const role = isBeta ? 'BETA' : 'USER';

            if (!await markKeyUsed(key, purpose, user.id)) {
                return json(409, { error: 'Этот ключ уже использован.' });
            }

            let updated;
            try {
                updated = await updateUser(user.id, {
                    license_key: key,
                    key_purpose: purpose,
                    key_activated_at: new Date().toISOString(),
                    subscription_until: until,
                    role,
                    hwid,
                });
            } catch (error) {
                await removeKeyUse(key);
                throw error;
            }
            if (!updated) {
                await removeKeyUse(key);
                return json(401, { error: 'Требуется вход.' });
            }

            await audit(user.id, `activate-${purpose}`, key.slice(-4));
            const message = purpose === 'beta'
                ? 'Beta-ключ активирован.'
                : result.forever
                    ? 'Ключ активирован. Подписка навсегда.'
                    : 'Ключ активирован.';

            return json(200, { ok: true, message, user: publicUser(updated) });
        }

        if (route === 'POST /api/hwid') {
            const user = await getSessionUser(req);
            if (!user) return json(401, { error: 'Требуется вход.' });

            const body = await readBody(req);
            const hwid = String(body.hwid || '').trim();
            if (!/^[A-Za-z0-9\-]{8,64}$/.test(hwid)) {
                return json(400, { error: 'Некорректный HWID.' });
            }

            const updated = await updateUser(user.id, { hwid });
            await audit(user.id, 'set-hwid', null);
            return json(200, { ok: true, user: publicUser(updated) });
        }

        if (route === 'POST /api/hwid/reset') {
            const user = await getSessionUser(req);
            if (!user) return json(401, { error: 'Требуется вход.' });
            if (!await rateLimit(`hwid:${user.id}`, 8, 60 * 60 * 1000)) {
                return json(429, { error: 'Слишком много попыток. Попробуйте позже.' });
            }

            const body = await readBody(req);
            const key = normKey(body.key);
            if (key.length < 12) {
                return json(400, { error: 'Введите ключ сброса HWID.' });
            }
            if (await keyAlreadyUsed(key)) {
                return json(409, { error: 'Этот ключ уже использован.' });
            }

            const hwid = String(body.hwid || user.hwid || 'site').trim();
            const result = await validateLicense(prettyKey(key), hwid, 'reset');
            if (!result.ok) {
                return json(422, { error: result.error, code: result.code });
            }

            if (!await markKeyUsed(key, 'reset', user.id)) {
                return json(409, { error: 'Этот ключ уже использован.' });
            }

            let updated;
            try {
                updated = await updateUser(user.id, {
                    hwid: null,
                    hwid_changed_at: new Date().toISOString(),
                });
            } catch (error) {
                await removeKeyUse(key);
                throw error;
            }
            if (!updated) {
                await removeKeyUse(key);
                return json(401, { error: 'Требуется вход.' });
            }

            await audit(user.id, 'reset-hwid', key.slice(-4));
            return json(200, {
                ok: true,
                message: 'HWID сброшен. Укажите HWID нового устройства.',
                user: publicUser(updated),
            });
        }

        if (route === 'POST /api/password') {
            const user = await getSessionUser(req);
            if (!user) return json(401, { error: 'Требуется вход.' });
            if (!await rateLimit(`pwd:${user.id}`, 8, 10 * 60 * 1000)) {
                return json(429, { error: 'Слишком много попыток. Подождите.' });
            }

            const body = await readBody(req);
            const current = String(body.current || '');
            const next = String(body.next || '');
            if (!safeEqual(scryptHash(current, user.password_salt), user.password_hash)) {
                return json(400, { error: 'Текущий пароль неверен.' });
            }
            if (next.length < 6) {
                return json(400, { error: 'Новый пароль должен содержать минимум 6 символов.' });
            }

            const salt = makeSalt();
            await updateUser(user.id, {
                password_hash: scryptHash(next, salt),
                password_salt: salt,
            });
            await deleteOtherSessions(user.id, user.token);
            await audit(user.id, 'change-password', null);
            return json(200, { ok: true, message: 'Пароль изменён.' });
        }

        if (route === 'GET /api/download') {
            return redirect('/download');
        }

        return json(404, { error: 'Не найдено.' });
    } catch (error) {
        if (error && error.code === 'body-too-large') {
            return json(413, { error: 'Слишком большой запрос.' });
        }
        if (error && error.code === 'bad-json') {
            return json(400, { error: 'Некорректный JSON.' });
        }
        console.error(`${route} failed:`, error);
        return json(500, { error: 'Внутренняя ошибка сервера.' });
    }
}

export const config = {
    path: '/api/*',
};
