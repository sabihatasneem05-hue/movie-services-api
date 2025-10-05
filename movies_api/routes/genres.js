'use strict';
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGenreList = void 0;
const parseGenres = (raw) => {
    if (!raw) {
        return [];
    }
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            return [];
        }
        return parsed
            .map((entry) => {
            if (!entry || typeof entry !== 'object') {
                return null;
            }
            const name = 'name' in entry ? entry.name : null;
            if (typeof name !== 'string' || !name.trim()) {
                return null;
            }
            const idValue = 'id' in entry ? entry.id : null;
            const id = typeof idValue === 'number' && Number.isFinite(idValue) ? idValue : null;
            return { id, name: name.trim() };
        })
            .filter((value) => value !== null);
    }
    catch (_error) {
        return [];
    }
};
const getGenreList = (db, _req, res) => {
    const query = 'SELECT genres FROM movies;';
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({
                code: 'GENRES_QUERY_FAILED',
                message: 'Failed to load genres',
                requestId: (res.locals && res.locals.requestId) || undefined,
            });
            return;
        }
        const uniqueGenres = new Map();
        for (const row of rows) {
            for (const genre of parseGenres(row.genres)) {
                const key = genre.name.toLowerCase();
                if (!uniqueGenres.has(key)) {
                    uniqueGenres.set(key, genre);
                }
            }
        }
        const payload = Array.from(uniqueGenres.values()).sort((a, b) => a.name.localeCompare(b.name));
        res.json(payload);
    });
};
exports.getGenreList = getGenreList;
