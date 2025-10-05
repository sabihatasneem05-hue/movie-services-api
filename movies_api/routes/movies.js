'use strict';
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const https_1 = __importDefault(require("https"));
const url_1 = require("url");
const PAGE_SIZE = 50;
class HttpError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
        this.name = 'HttpError';
    }
}
const ERROR_CODES = {
    INVALID_PAGE_FORMAT: 'INVALID_PAGE_FORMAT',
    INVALID_PAGE_VALUE: 'INVALID_PAGE_VALUE',
    INVALID_YEAR: 'INVALID_YEAR',
    GENRE_REQUIRED: 'GENRE_REQUIRED',
    MOVIE_NOT_FOUND: 'MOVIE_NOT_FOUND',
};
const handleAsync = (fn) => {
    return (req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
        try {
            yield fn(req, res, next);
        }
        catch (error) {
            if (error instanceof HttpError) {
                res.status(error.status).json(buildErrorBody(res, error.code, error.message));
                return;
            }
            next(error);
        }
    });
};
const queryAll = (db, sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(rows);
        });
    });
};
const queryOne = (db, sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(row);
        });
    });
};
const parsePage = (query) => {
    const raw = query.page;
    if (!raw) {
        return 1;
    }
    if (Array.isArray(raw)) {
        throw new HttpError(400, ERROR_CODES.INVALID_PAGE_FORMAT, 'Page must be a single value');
    }
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
        throw new HttpError(400, ERROR_CODES.INVALID_PAGE_VALUE, 'Invalid page parameter');
    }
    return parsed;
};
const formatBudget = (budget) => {
    if (budget === null || budget === undefined) {
        return null;
    }
    const formatter = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    });
    return formatter.format(budget);
};
const parseJsonArray = (value) => {
    if (!value) {
        return [];
    }
    try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
    }
    catch (error) {
        return [];
    }
};
const extractNames = (items) => {
    return items
        .map((item) => {
        if (typeof item === 'string') {
            return item;
        }
        if (item && typeof item === 'object' && 'name' in item) {
            const candidate = item.name;
            return typeof candidate === 'string' ? candidate : null;
        }
        return null;
    })
        .filter((name) => Boolean(name));
};
const buildErrorBody = (res, code, message) => ({
    code,
    message,
    requestId: (res.locals && res.locals.requestId) || undefined,
});
const toSummary = (row) => ({
    imdbId: row.imdbId,
    title: row.title,
    genres: extractNames(parseJsonArray(row.genres)),
    releaseDate: row.releaseDate,
    budget: formatBudget(row.budget),
});
const averageFromRatings = (ratingsDb, movieId) => __awaiter(void 0, void 0, void 0, function* () {
    const row = yield queryOne(ratingsDb, 'SELECT AVG(rating) as averageRating FROM ratings WHERE movieId = ?;', [movieId]);
    if (!row || row.averageRating === null || Number.isNaN(row.averageRating)) {
        return null;
    }
    const rounded = Number(row.averageRating.toFixed(2));
    return rounded;
});
const fetchRottenTomatoesScore = (imdbId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const apiKey = process.env.OMDB_API_KEY;
    if (!apiKey) {
        return {
            source: 'Rotten Tomatoes',
            value: null,
            note: 'OMDB_API_KEY is not configured',
        };
    }
    const endpoint = new url_1.URL('https://www.omdbapi.com/');
    endpoint.searchParams.set('i', imdbId);
    endpoint.searchParams.set('apikey', apiKey);
    let payload;
    try {
        payload = yield new Promise((resolve, reject) => {
            const request = https_1.default.get(endpoint, (response) => {
                if (!response.statusCode || response.statusCode >= 400) {
                    response.resume();
                    reject(new Error(`OMDB request failed with status ${response.statusCode}`));
                    return;
                }
                const chunks = [];
                response.on('data', (chunk) => chunks.push(chunk));
                response.on('end', () => resolve(Buffer.concat(chunks).toString()));
            });
            request.on('error', reject);
            request.setTimeout(5000, () => {
                request.destroy(new Error('OMDB request timed out'));
            });
        });
    }
    catch (error) {
        return {
            source: 'Rotten Tomatoes',
            value: null,
            note: error instanceof Error ? error.message : 'Failed to reach OMDB',
        };
    }
    try {
        const parsed = JSON.parse(payload);
        if (parsed.Response === 'False') {
            return {
                source: 'Rotten Tomatoes',
                value: null,
                note: parsed.Error || 'Movie not found in OMDB',
            };
        }
        const rating = (parsed.Ratings || []).find((entry) => entry.Source === 'Rotten Tomatoes');
        return {
            source: 'Rotten Tomatoes',
            value: (_a = rating === null || rating === void 0 ? void 0 : rating.Value) !== null && _a !== void 0 ? _a : null,
            note: rating ? undefined : 'Rotten Tomatoes score not available',
        };
    }
    catch (error) {
        return {
            source: 'Rotten Tomatoes',
            value: null,
            note: 'Failed to parse OMDB response',
        };
    }
});
const buildPagination = (page, total) => {
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    return {
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
    };
};
const listMoviesHandler = (moviesDb) => (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const page = parsePage(req.query);
    const offset = (page - 1) * PAGE_SIZE;
    const [rows, countRow] = yield Promise.all([
        queryAll(moviesDb, 'SELECT movieId, imdbId, title, overview, productionCompanies, releaseDate, budget, runtime, language, genres FROM movies ORDER BY title ASC LIMIT ? OFFSET ?;', [PAGE_SIZE, offset]),
        queryOne(moviesDb, 'SELECT COUNT(*) as total FROM movies;'),
    ]);
    const total = (_a = countRow === null || countRow === void 0 ? void 0 : countRow.total) !== null && _a !== void 0 ? _a : 0;
    res.json({
        pagination: buildPagination(page, total),
        data: rows.map(toSummary),
    });
});
const listMoviesByYearHandler = (moviesDb) => (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const rawYear = req.params.year;
    const year = parseInt(rawYear, 10);
    if (Number.isNaN(year) || rawYear.length !== 4) {
        throw new HttpError(400, ERROR_CODES.INVALID_YEAR, 'Year must be a four digit number');
    }
    const sortQuery = typeof req.query.sort === 'string' && req.query.sort.toLowerCase() === 'desc' ? 'DESC' : 'ASC';
    const page = parsePage(req.query);
    const offset = (page - 1) * PAGE_SIZE;
    const pattern = `${year}-%`;
    const [rows, countRow] = yield Promise.all([
        queryAll(moviesDb, `SELECT movieId, imdbId, title, overview, productionCompanies, releaseDate, budget, runtime, language, genres
       FROM movies
       WHERE releaseDate LIKE ?
       ORDER BY releaseDate ${sortQuery}, title ASC
       LIMIT ? OFFSET ?;`, [pattern, PAGE_SIZE, offset]),
        queryOne(moviesDb, 'SELECT COUNT(*) as total FROM movies WHERE releaseDate LIKE ?;', [pattern]),
    ]);
    const total = (_a = countRow === null || countRow === void 0 ? void 0 : countRow.total) !== null && _a !== void 0 ? _a : 0;
    res.json({
        pagination: buildPagination(page, total),
        data: rows.map(toSummary),
    });
});
const listMoviesByGenreHandler = (moviesDb) => (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const rawGenre = (req.params.genre || '').trim();
    if (!rawGenre) {
        throw new HttpError(400, ERROR_CODES.GENRE_REQUIRED, 'Genre is required');
    }
    const normalized = rawGenre.toLowerCase();
    const normalizedPattern = `%"name":"${normalized}"%`;
    const spacedPattern = `%"name": "${normalized}"%`;
    const page = parsePage(req.query);
    const offset = (page - 1) * PAGE_SIZE;
    const [rows, countRow] = yield Promise.all([
        queryAll(moviesDb, `SELECT movieId, imdbId, title, overview, productionCompanies, releaseDate, budget, runtime, language, genres
       FROM movies
       WHERE lower(genres) LIKE ? OR lower(genres) LIKE ?
       ORDER BY title ASC
       LIMIT ? OFFSET ?;`, [normalizedPattern, spacedPattern, PAGE_SIZE, offset]),
        queryOne(moviesDb, 'SELECT COUNT(*) as total FROM movies WHERE lower(genres) LIKE ? OR lower(genres) LIKE ?;', [normalizedPattern, spacedPattern]),
    ]);
    const total = (_a = countRow === null || countRow === void 0 ? void 0 : countRow.total) !== null && _a !== void 0 ? _a : 0;
    res.json({
        pagination: buildPagination(page, total),
        data: rows.map(toSummary),
    });
});
const movieDetailsHandler = (moviesDb, ratingsDb) => (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const imdbId = req.params.imdbId;
    const movie = yield queryOne(moviesDb, 'SELECT movieId, imdbId, title, overview, productionCompanies, releaseDate, budget, runtime, language, genres FROM movies WHERE imdbId = ?;', [imdbId]);
    if (!movie) {
        throw new HttpError(404, ERROR_CODES.MOVIE_NOT_FOUND, 'Movie not found');
    }
    const [averageRating, rottenTomatoes] = yield Promise.all([
        averageFromRatings(ratingsDb, movie.movieId),
        fetchRottenTomatoesScore(imdbId),
    ]);
    const ratings = [];
    ratings.push({
        source: 'Community',
        value: averageRating,
        note: averageRating !== null ? 'Average user rating (1-5 scale)' : 'No local ratings available',
    });
    if (rottenTomatoes) {
        ratings.push(rottenTomatoes);
    }
    const ratingsBySource = ratings.reduce((acc, rating) => {
        acc[rating.source] = rating;
        return acc;
    }, {});
    const details = Object.assign(Object.assign({}, toSummary(movie)), { description: movie.overview, runtime: movie.runtime, originalLanguage: movie.language, averageRating, productionCompanies: extractNames(parseJsonArray(movie.productionCompanies)), ratings,
        ratingsBySource });
    res.json(details);
});
const createMoviesRouter = (moviesDb, ratingsDb) => {
    const router = (0, express_1.Router)();
    router.get('/', handleAsync(listMoviesHandler(moviesDb)));
    router.get('/year/:year', handleAsync(listMoviesByYearHandler(moviesDb)));
    router.get('/genre/:genre', handleAsync(listMoviesByGenreHandler(moviesDb)));
    router.get('/:imdbId', handleAsync(movieDetailsHandler(moviesDb, ratingsDb)));
    return router;
};
exports.default = createMoviesRouter;
