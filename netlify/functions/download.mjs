import {
    DOWNLOAD_TITLE,
    getDataStore,
    getSessionUser,
    json,
    redirect,
} from '../lib/core.mjs';

export default async function handler(req) {
    const user = await getSessionUser(req);
    if (!user) return redirect('/#/login');

    if (process.env.LOADER_URL) {
        return redirect(process.env.LOADER_URL);
    }

    const blob = await getDataStore().get(`loader/${DOWNLOAD_TITLE}`, {
        type: 'blob',
        consistency: 'strong',
    });

    if (!blob) {
        return json(404, {
            error: 'Файл лоадера не найден. Загрузите установщик в Netlify Blobs.',
        });
    }

    return new Response(blob, {
        status: 200,
        headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(blob.size),
            'Content-Disposition': `attachment; filename="${DOWNLOAD_TITLE}"`,
            'Cache-Control': 'no-store',
        },
    });
}

export const config = {
    path: '/download',
};
