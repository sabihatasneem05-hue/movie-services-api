'use strict';

import { Router, Request, Response, NextFunction } from 'express';
import { Database } from 'sqlite3';
import https from 'https';
import { URL } from 'url';

const PAGE_SIZE = 50;

class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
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
} as const;

interface MovieRow {
  movieId: number;
  imdbId: string;
  title: string;
  overview: string | null;
  productionCompanies: string | null;
  releaseDate: string | null;
  budget: number | null;
  runtime: number | null;
  language: string | null;
  genres: string | null;
}

interface MovieSummary {
  imdbId: string;
  title: string;
  genres: string[];
  releaseDate: string | null;
  budget: string | null;
}

interface MovieDetails extends MovieSummary {
  description: string | null;
  runtime: number | null;
  originalLanguage: string | null;
  productionCompanies: string[];
  averageRating: number | null;
  ratings: RatingDetail[];
  ratingsBySource: Record<string, RatingDetail>;
}

interface RatingDetail {
  source: string;
  value: string | number | null;
  note?: string;
}

type QueryParams = Record<string, unknown>;

type RequestHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

const handleAsync = (fn: RequestHandler) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await fn(req, res, next);
    } catch (error) {
      if (error instanceof HttpError) {
        res.status(error.status).json(buildErrorBody(res, error.code, error.message));
        return;
      }
      next(error);
    }
  };
};

const queryAll = <T>(db: Database, sql: string, params: unknown[] = []): Promise<T[]> => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows as T[]);
    });
  });
};

const queryOne = <T>(db: Database, sql: string, params: unknown[] = []): Promise<T | undefined> => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(row as T | undefined);
    });
  });
};

const parsePage = (query: QueryParams): number => {
  const raw = query.page;
  if (!raw) {
    return 1;
  }
  if (Array.isArray(raw)) {
    throw new HttpError(400, ERROR_CODES.INVALID_PAGE_FORMAT, 'Page must be a single value');
  }
  const parsed = parseInt(raw as string, 10);
  if (Number.isNaN(parsed) || parsed < 1) {
    throw new HttpError(400, ERROR_CODES.INVALID_PAGE_VALUE, 'Invalid page parameter');
  }
  return parsed;
};

const formatBudget = (budget: number | null): string | null => {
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

const parseJsonArray = (value: string | null): unknown[] => {
  if (!value) {
    return [];
  }
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
};

const extractNames = (items: unknown[]): string[] => {
  return items
    .map((item) => {
      if (typeof item === 'string') {
        return item;
      }
      if (item && typeof item === 'object' && 'name' in (item as Record<string, unknown>)) {
        const candidate = (item as Record<string, unknown>).name;
        return typeof candidate === 'string' ? candidate : null;
      }
      return null;
    })
    .filter((name): name is string => Boolean(name));
};

const buildErrorBody = (res: Response, code: string, message: string) => ({
  code,
  message,
  requestId: (res.locals && res.locals.requestId) || undefined,
});

const toSummary = (row: MovieRow): MovieSummary => ({
  imdbId: row.imdbId,
  title: row.title,
  genres: extractNames(parseJsonArray(row.genres)),
  releaseDate: row.releaseDate,
  budget: formatBudget(row.budget),
});

const averageFromRatings = async (ratingsDb: Database, movieId: number): Promise<number | null> => {
  const row = await queryOne<{ averageRating: number | null }>(
    ratingsDb,
    'SELECT AVG(rating) as averageRating FROM ratings WHERE movieId = ?;',
    [movieId]
  );
  if (!row || row.averageRating === null || Number.isNaN(row.averageRating)) {
    return null;
  }
  const rounded = Number(row.averageRating.toFixed(2));
  return rounded;
};

const fetchRottenTomatoesScore = async (imdbId: string): Promise<RatingDetail | null> => {
  const apiKey = process.env.OMDB_API_KEY;
  if (!apiKey) {
    return {
      source: 'Rotten Tomatoes',
      value: null,
      note: 'OMDB_API_KEY is not configured',
    };
  }

  const endpoint = new URL('https://www.omdbapi.com/');
  endpoint.searchParams.set('i', imdbId);
  endpoint.searchParams.set('apikey', apiKey);

  let payload: string;
  try {
    payload = await new Promise<string>((resolve, reject) => {
      const request = https.get(endpoint, (response) => {
        if (!response.statusCode || response.statusCode >= 400) {
          response.resume();
          reject(new Error(`OMDB request failed with status ${response.statusCode}`));
          return;
        }

        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(chunk as Buffer));
        response.on('end', () => resolve(Buffer.concat(chunks).toString()));
      });

      request.on('error', reject);
      request.setTimeout(5000, () => {
        request.destroy(new Error('OMDB request timed out'));
      });
    });
  } catch (error) {
    return {
      source: 'Rotten Tomatoes',
      value: null,
      note: error instanceof Error ? error.message : 'Failed to reach OMDB',
    };
  }

  try {
    const parsed = JSON.parse(payload) as {
      Response?: string;
      Error?: string;
      Ratings?: { Source?: string; Value?: string }[];
    };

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
      value: rating?.Value ?? null,
      note: rating ? undefined : 'Rotten Tomatoes score not available',
    };
  } catch (error) {
    return {
      source: 'Rotten Tomatoes',
      value: null,
      note: 'Failed to parse OMDB response',
    };
  }
};

const buildPagination = (page: number, total: number) => {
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

const listMoviesHandler = (
  moviesDb: Database
): RequestHandler => async (req, res) => {
  const page = parsePage(req.query);
  const offset = (page - 1) * PAGE_SIZE;

  const [rows, countRow] = await Promise.all([
    queryAll<MovieRow>(
      moviesDb,
      'SELECT movieId, imdbId, title, overview, productionCompanies, releaseDate, budget, runtime, language, genres FROM movies ORDER BY title ASC LIMIT ? OFFSET ?;',
      [PAGE_SIZE, offset]
    ),
    queryOne<{ total: number }>(moviesDb, 'SELECT COUNT(*) as total FROM movies;'),
  ]);

  const total = countRow?.total ?? 0;
  res.json({
    pagination: buildPagination(page, total),
    data: rows.map(toSummary),
  });
};

const listMoviesByYearHandler = (
  moviesDb: Database
): RequestHandler => async (req, res) => {
  const rawYear = req.params.year;
  const year = parseInt(rawYear, 10);
  if (Number.isNaN(year) || rawYear.length !== 4) {
    throw new HttpError(400, ERROR_CODES.INVALID_YEAR, 'Year must be a four digit number');
  }

  const sortQuery = typeof req.query.sort === 'string' && req.query.sort.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

  const page = parsePage(req.query);
  const offset = (page - 1) * PAGE_SIZE;

  const pattern = `${year}-%`;

  const [rows, countRow] = await Promise.all([
    queryAll<MovieRow>(
      moviesDb,
      `SELECT movieId, imdbId, title, overview, productionCompanies, releaseDate, budget, runtime, language, genres
       FROM movies
       WHERE releaseDate LIKE ?
       ORDER BY releaseDate ${sortQuery}, title ASC
       LIMIT ? OFFSET ?;`,
      [pattern, PAGE_SIZE, offset]
    ),
    queryOne<{ total: number }>(
      moviesDb,
      'SELECT COUNT(*) as total FROM movies WHERE releaseDate LIKE ?;',
      [pattern]
    ),
  ]);

  const total = countRow?.total ?? 0;
  res.json({
    pagination: buildPagination(page, total),
    data: rows.map(toSummary),
  });
};

const listMoviesByGenreHandler = (
  moviesDb: Database
): RequestHandler => async (req, res) => {
  const rawGenre = (req.params.genre || '').trim();
  if (!rawGenre) {
    throw new HttpError(400, ERROR_CODES.GENRE_REQUIRED, 'Genre is required');
  }

  const normalized = rawGenre.toLowerCase();
  const normalizedPattern = `%"name":"${normalized}"%`;
  const spacedPattern = `%"name": "${normalized}"%`;

  const page = parsePage(req.query);
  const offset = (page - 1) * PAGE_SIZE;

  const [rows, countRow] = await Promise.all([
    queryAll<MovieRow>(
      moviesDb,
      `SELECT movieId, imdbId, title, overview, productionCompanies, releaseDate, budget, runtime, language, genres
       FROM movies
       WHERE lower(genres) LIKE ? OR lower(genres) LIKE ?
       ORDER BY title ASC
       LIMIT ? OFFSET ?;`,
      [normalizedPattern, spacedPattern, PAGE_SIZE, offset]
    ),
    queryOne<{ total: number }>(
      moviesDb,
      'SELECT COUNT(*) as total FROM movies WHERE lower(genres) LIKE ? OR lower(genres) LIKE ?;',
      [normalizedPattern, spacedPattern]
    ),
  ]);

  const total = countRow?.total ?? 0;
  res.json({
    pagination: buildPagination(page, total),
    data: rows.map(toSummary),
  });
};

const movieDetailsHandler = (
  moviesDb: Database,
  ratingsDb: Database
): RequestHandler => async (req, res) => {
  const imdbId = req.params.imdbId;
  const movie = await queryOne<MovieRow>(
    moviesDb,
    'SELECT movieId, imdbId, title, overview, productionCompanies, releaseDate, budget, runtime, language, genres FROM movies WHERE imdbId = ?;',
    [imdbId]
  );

  if (!movie) {
    throw new HttpError(404, ERROR_CODES.MOVIE_NOT_FOUND, 'Movie not found');
  }

  const [averageRating, rottenTomatoes] = await Promise.all([
    averageFromRatings(ratingsDb, movie.movieId),
    fetchRottenTomatoesScore(imdbId),
  ]);

  const ratings: RatingDetail[] = [];
  ratings.push({
    source: 'Community',
    value: averageRating,
    note: averageRating !== null ? 'Average user rating (1-5 scale)' : 'No local ratings available',
  });

  if (rottenTomatoes) {
    ratings.push(rottenTomatoes);
  }

  const ratingsBySource = ratings.reduce<Record<string, RatingDetail>>((acc, rating) => {
    acc[rating.source] = rating;
    return acc;
  }, {});

  const details: MovieDetails = {
    ...toSummary(movie),
    description: movie.overview,
    runtime: movie.runtime,
    originalLanguage: movie.language,
    averageRating,
    productionCompanies: extractNames(parseJsonArray(movie.productionCompanies)),
    ratings,
    ratingsBySource,
  };

  res.json(details);
};

const createMoviesRouter = (moviesDb: Database, ratingsDb: Database): Router => {
  const router = Router();

  router.get('/', handleAsync(listMoviesHandler(moviesDb)));
  router.get('/year/:year', handleAsync(listMoviesByYearHandler(moviesDb)));
  router.get('/genre/:genre', handleAsync(listMoviesByGenreHandler(moviesDb)));
  router.get('/:imdbId', handleAsync(movieDetailsHandler(moviesDb, ratingsDb)));

  return router;
};

export default createMoviesRouter;
