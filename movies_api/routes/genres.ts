'use strict';

import { Database } from 'sqlite3';
import { Request, Response } from 'express';

interface GenreRow {
  genres?: string | null;
}

interface GenreSummary {
  id: number | null;
  name: string;
}

const parseGenres = (raw: string | null | undefined): GenreSummary[] => {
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

        const name = 'name' in entry ? (entry as { name?: unknown }).name : null;
        if (typeof name !== 'string' || !name.trim()) {
          return null;
        }

        const idValue = 'id' in entry ? (entry as { id?: unknown }).id : null;
        const id = typeof idValue === 'number' && Number.isFinite(idValue) ? idValue : null;

        return { id, name: name.trim() } as GenreSummary;
      })
      .filter((value): value is GenreSummary => value !== null);
  } catch (_error) {
    return [];
  }
};

export const getGenreList = (db: Database, _req: Request, res: Response): void => {
  const query = 'SELECT genres FROM movies;';

  db.all(query, [], (err: Error | null, rows: GenreRow[]) => {
    if (err) {
      res.status(500).json({
        code: 'GENRES_QUERY_FAILED',
        message: 'Failed to load genres',
        requestId: (res.locals && res.locals.requestId) || undefined,
      });
      return;
    }

    const uniqueGenres = new Map<string, GenreSummary>();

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
