'use strict';

import { randomUUID } from 'crypto';
import path from 'path';
import express, { Request, Response, NextFunction } from 'express';
import swaggerUi from 'swagger-ui-express';
import { Database, OPEN_READONLY } from 'sqlite3';
import createMoviesRouter from './routes/movies';
import { getGenreList } from './routes/genres';
import { getRating } from './routes/ratings';
import swaggerDocument from './swagger';

const app = express();
const PORT = process.env.PORT || 3000;

const ratingsDb = new Database('./movies_api/db/ratings.db', OPEN_READONLY, (err: Error | null) => {
  if (err) {
    console.error('Error opening ratings database:', err.message);
  } else {
    console.log('Ratings database opened successfully');
  }
});

const moviesDb = new Database('./movies_api/db/movies.db', OPEN_READONLY, (err: Error | null) => {
  if (err) {
    console.error('Error opening movies database:', err.message);
  } else {
    console.log('Movies database opened successfully');
  }
});

app.use(express.json());

app.use((req: Request, res: Response, next: NextFunction) => {
  const requestId = randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
});

const publicDir = path.join(__dirname, 'public');
app.use('/ui', express.static(publicDir));

app.get('/', (req: Request, res: Response) => {
  res.send('Welcome to the movie API!');
});

app.get('/genres', (req: Request, res: Response) => {
  getGenreList(moviesDb, req, res);
});

app.get('/heartbeat', (req: Request, res: Response) => {
  res.send('Have fun with the project!');
});

app.get('/ratings/:movieId', (req: Request, res: Response) => {
  getRating(ratingsDb, req, res);
});

app.use('/movies', createMoviesRouter(moviesDb, ratingsDb));

app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
app.get('/docs.json', (_req: Request, res: Response) => {
  res.json(swaggerDocument);
});

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const requestId = res.locals.requestId;
  console.error(`[${requestId ?? 'unknown'}] Unhandled error:`, err);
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
  console.log(`  • Demo UI: ${baseUrl}/ui/`);
});
