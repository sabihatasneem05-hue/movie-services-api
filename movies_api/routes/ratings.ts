'use strict';

import { Database } from 'sqlite3';
import { Request, Response } from 'express';

interface RatingRow {
  rating: number;
}

const ERROR_CODES = {
  INVALID_MOVIE_ID: 'INVALID_MOVIE_ID',
  RATINGS_QUERY_FAILED: 'RATINGS_QUERY_FAILED',
  RATINGS_NOT_FOUND: 'RATINGS_NOT_FOUND',
} as const;

const buildErrorBody = (res: Response, code: string, message: string) => ({
  code,
  message,
  requestId: (res.locals && res.locals.requestId) || undefined,
});

export const getRating = (db: Database, req: Request, res: Response): void => {
  const rawMovieId = req.params.movieId;
  const movieId = parseInt(rawMovieId, 10);

  if (Number.isNaN(movieId)) {
    res.status(400).json(buildErrorBody(res, ERROR_CODES.INVALID_MOVIE_ID, 'movieId must be a number'));
    return;
  }

  const query = 'SELECT rating FROM ratings WHERE movieId = ?;';

  db.all(query, [movieId], (err: Error | null, rows: RatingRow[]) => {
    if (err) {
      res.status(500).json(buildErrorBody(res, ERROR_CODES.RATINGS_QUERY_FAILED, 'Failed to load ratings'));
      return;
    }

    if (!rows || rows.length === 0) {
      res.status(404).json(buildErrorBody(res, ERROR_CODES.RATINGS_NOT_FOUND, 'No ratings found'));
      return;
    }

    const total = rows.reduce((acc, row) => acc + row.rating, 0);
    const average = Number((total / rows.length).toFixed(2));

    res.json({
      movieId,
      averageRating: average,
      ratingsCount: rows.length,
    });
  });
};
