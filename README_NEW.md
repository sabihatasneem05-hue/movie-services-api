# Movie API Guide

Interview-ready notes for running, demonstrating, and explaining the Movie API implementation.

## 1. Architecture Overview
- **SQLite sources**: `movies_api/db/movies.db` (catalog metadata) and `movies_api/db/ratings.db` (community votes) are bundled snapshots opened in read-only mode. Promisified helpers (`queryAll`, `queryOne`) keep route handlers async/await friendly.
- **External enrichment**: Only `GET /movies/:imdbId` contacts OMDB (via `fetchRottenTomatoesScore`) to pull Rotten Tomatoes data. List endpoints rely solely on SQLite.
- **Express stack**: `movies_api/index.ts` wires middleware, request IDs, Swagger, static UI, and startup logging. `movies_api/routes/` contains resource-specific controllers.

## 2. Prerequisites
- Node.js 20.x and npm
- Git (for your private clone)
- Optional: SQLite CLI if you want to inspect the bundled databases

## 3. Environment & OMDB Setup
1. Open `.env.local` (already tracked in `.gitignore`) and provide your key:
   ```env
   OMDB_API_KEY=your_key_here
   ```
2. Export the variable in the shell you will use (`export OMDB_API_KEY=...` on macOS/Linux or `set OMDB_API_KEY=...` on Windows).
3. Without a key, movie detail requests still succeed but the Rotten Tomatoes entry returns `value: null` with a descriptive `note`.

## 4. Install & Run
```bash
npm install
npm run dev        # nodemon watches movies_api/index.ts on http://localhost:3000
# npm run build   # optional: compile to dist/
# npm start       # optional: run compiled JS from dist/
```
Startup logs list every key URL, including Swagger and the interactive UI.

## 5. Docs & Demo Surfaces
- Swagger UI - `http://localhost:3000/docs`
- OpenAPI JSON - `http://localhost:3000/docs.json`
- Interactive Console - `http://localhost:3000/ui/`
  - Tabbed single-page app for all endpoints
  - Tables for list responses with clickable IMDB IDs that jump to the Movie Details tab and auto-fetch
  - Raw JSON and `X-Request-Id` visible under every panel for debugging

## 6. Request Flow & Error Contract
1. JSON body parser runs first.
2. Middleware assigns a UUID, stores it on `res.locals.requestId`, and echoes `X-Request-Id`.
3. Route handlers throw a custom `HttpError` (status + code); the async wrapper responds with `{ code, message, requestId }`. Unexpected errors fall back to the same shape with `INTERNAL_SERVER_ERROR`.
4. The OpenAPI spec documents every error code with real examples.

## 7. Core Endpoints
| Method | Path | Purpose | Highlights |
| --- | --- | --- | --- |
| GET | `/` | Greeting | Simple smoke test; returns text. |
| GET | `/heartbeat` | Health check | Text response plus `X-Request-Id` header. |
| GET | `/docs` | Swagger UI | Full OpenAPI console. |
| GET | `/docs.json` | OpenAPI JSON | Use for client generation. |
| GET | `/genres` | Unique genres | Parses JSON arrays from `movies.db`, deduplicates, returns `name` and optional `id`. |
| GET | `/ratings/:movieId` | Community ratings | Accepts **internal numeric** `movieId` from `ratings.db`; returns average (1-5) and vote count. |
| GET | `/movies` | Paginated catalog | 50 per page, alphabetical, USD budgets. |
| GET | `/movies/year/:year` | Year filter | Validates four-digit year, supports `page` and `sort=asc|desc`. |
| GET | `/movies/genre/:genre` | Genre filter | Case-insensitive search across stored JSON. |
| GET | `/movies/:imdbId` | Movie details | Combines catalog fields, average rating, Rotten Tomatoes score, and `ratingsBySource` map. |

## 8. Data Flow Snapshot
```
Client -> Express
  -> SQLite movies.db (list/detail metadata)
  -> SQLite ratings.db (community averages)
  -> OMDB API (only for Rotten Tomatoes enrichment)
<- Response + X-Request-Id
```
Treat the SQLite files as fixtures; do not modify or commit regenerated binaries.

## 9. Demo Script (Suggested)
1. `npm run dev`; point out the startup banner listing `/heartbeat`, `/movies`, `/docs`, `/ui`, etc.
2. `curl http://localhost:3000/heartbeat` to show liveness and the request ID header.
3. Open Swagger to highlight the documented error payloads (400/404/500).
4. Browse to `/ui/`:
   - **All Movies** tab - load page 1, click an IMDB ID to jump into **Movie Details** and highlight `ratings` vs `ratingsBySource`.
   - **Movies by Year** - demonstrate validation (bad input vs `1994`).
   - **Genres** - show the deduplicated list and count summary.
5. Mention that `/ratings/:movieId` relies on local numeric IDs; the Movie Details tab already surfaces the same average rating.

## 10. Validation & Future Enhancements
- TypeScript check: `npx tsc --noEmit`
- Manual checks: run `npm run dev`, hit `/heartbeat`, explore `/docs` and `/ui/`.
- Potential follow-ups:
  - Accept new ratings via authenticated POST endpoints with validation and throttling.
  - Cache OMDB responses to reduce latency and external quota usage.
  - Add Jest + Supertest integration suites under `movies_api/tests/` once functionality stabilises.
  - Ship a Dockerfile and CI workflow for type/test automation.

## 11. File Cheat Sheet
- `movies_api/index.ts` - request ID middleware, Swagger mounting, static UI served at `/ui`, startup log banner.
- `movies_api/routes/movies.ts` - pagination helpers, enriched detail response, error normalisation, `ratingsBySource` map.
- `movies_api/routes/genres.ts` - safe JSON parsing, deduplication, structured errors.
- `movies_api/routes/ratings.ts` - numeric validation, average aggregation, consistent error payloads.
- `movies_api/swagger.ts` - full OpenAPI spec with success/error examples and `X-Request-Id` header component.
- `movies_api/public/index.html` - tabbed SPA with tables, clickable IMDB IDs, raw payload view.

Keep this guide nearby during the interview—it ties together SQLite usage, OMDB enrichment, the error contract, Swagger docs, and the new demo UI so you can walk through the system confidently.

