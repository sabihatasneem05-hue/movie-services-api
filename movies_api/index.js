'use strict';
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const crypto_1 = require("crypto");
const express_1 = __importDefault(require("express"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const sqlite3_1 = require("sqlite3");
const movies_1 = __importDefault(require("./routes/movies"));
const genres_1 = require("./routes/genres");
const ratings_1 = require("./routes/ratings");
const swagger_1 = __importDefault(require("./swagger"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3000;
const ratingsDb = new sqlite3_1.Database('./movies_api/db/ratings.db', sqlite3_1.OPEN_READONLY, (err) => {
    if (err) {
        console.error('Error opening ratings database:', err.message);
    }
    else {
        console.log('Ratings database opened successfully');
    }
});
const moviesDb = new sqlite3_1.Database('./movies_api/db/movies.db', sqlite3_1.OPEN_READONLY, (err) => {
    if (err) {
        console.error('Error opening movies database:', err.message);
    }
    else {
        console.log('Movies database opened successfully');
    }
});
app.use(express_1.default.json());
app.use((req, res, next) => {
    const requestId = (0, crypto_1.randomUUID)();
    res.locals.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
});
app.get('/', (req, res) => {
    res.send('Welcome to the movie API!');
});
app.get('/genres', (req, res) => {
    (0, genres_1.getGenreList)(moviesDb, req, res);
});
app.get('/heartbeat', (req, res) => {
    res.send('Have fun with the project!');
});
app.get('/ratings/:movieId', (req, res) => {
    (0, ratings_1.getRating)(ratingsDb, req, res);
});
app.use('/movies', (0, movies_1.default)(moviesDb, ratingsDb));
app.use('/docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swagger_1.default));
app.get('/docs.json', (_req, res) => {
    res.json(swagger_1.default);
});
app.use((err, req, res, _next) => {
    const requestId = res.locals.requestId;
    console.error(`[${requestId !== null && requestId !== void 0 ? requestId : 'unknown'}] Unhandled error:`, err);
    res.status(500).json({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Unexpected server error',
        requestId,
    });
});
app.listen(PORT, () => {
    const baseUrl = `http://localhost:${PORT}`;
    console.log(`Server is running on ${baseUrl}`);
    console.log('Available endpoints:');
    console.log(`  • Heartbeat: ${baseUrl}/heartbeat`);
    console.log(`  • Movies API: ${baseUrl}/movies`);
    console.log(`  • Genres: ${baseUrl}/genres`);
    console.log(`  • Ratings: ${baseUrl}/ratings/{movieId}`);
    console.log(`  • Swagger UI: ${baseUrl}/docs`);
    console.log(`  • Swagger JSON: ${baseUrl}/docs.json`);
});
