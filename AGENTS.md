# Repository Guidelines

## Project Structure & Module Organization
- `movies_api/index.ts` boots the Express server and wires route modules.
- `movies_api/routes/` contains route handlers; keep new endpoints grouped by resource.
- `movies_api/db/` stores SQLite snapshots used in read-only mode; do not modify or commit regenerated binaries.
- `dist/` is created by `npm run build` for compiled JS; purge before committing if artifacts sneak in.

## Build, Test, and Development Commands
- `npm install` installs dependencies; run after pulling lockfile changes.
- `npm run dev` launches the TypeScript server via nodemon for hot reloads.
- `npm run build` compiles TypeScript into `dist/`; use before packaging or deployment.
- `npm start` serves the compiled build; ensures parity with production runtime.

## Coding Style & Naming Conventions
- Use TypeScript with 2-space indentation, single quotes, and `const`/`let` over `var`.
- Export route functions as verbs (`getMovie`, `getGenreList`) and keep filenames plural (`movies.ts`).
- Prefer async/await over callbacks when expanding database access layers; wrap SQLite calls via Promises for clarity.
- Run `npx tsc --noEmit` when touching types to catch regressions early.

## Testing Guidelines
- Add integration tests under `movies_api/tests/` using Jest + Supertest; mirror route filenames for clarity.
- Name test files `*.spec.ts` and ensure each suite verifies both happy path and edge status codes.
- Record manual smoke checks with `curl http://localhost:3000/heartbeat` whenever automated tests are absent.
- Target >=80% statement coverage before submitting substantial API changes.

## Commit & Pull Request Guidelines
- Follow Conventional Commits (`feat:`, `fix:`, `chore:`) to keep history searchable.
- Scope commits narrowly; include affected route names or database touchpoints in the description.
- PRs must outline changes, endpoints touched, data migrations, and local test commands executed.
- Attach screenshots or sample responses for new routes, and link the tracking issue or ticket.

## Security & Environment Notes
- Never commit secrets; environment configuration lives in `.env.local` ignored by default; keep local copies only.
- Treat the bundled SQLite files as read-only fixtures and refresh them via a dedicated migration PR when needed.
- Validate incoming params with lightweight guards before touching the database to avoid injection vectors.
