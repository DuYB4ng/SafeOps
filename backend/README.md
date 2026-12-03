# SafeOps Base Backend

NestJS 11, TypeScript strict, PostgreSQL 16 and TypeORM (migrations only).
Use pnpm 10.34.9, matching the root workspace. Install local dependencies from
the repository root; run backend scripts with `corepack pnpm --dir backend <script>`.
The backend lockfile supports the independent Docker build context.

## Development

```powershell
cd ..
corepack pnpm install --frozen-lockfile
cd backend
Copy-Item .env.example .env
docker compose up -d --build
```

Use development-only credentials in .env; replace secrets before deployment.
The local .env uses POSTGRES_HOST=localhost and POSTGRES_PORT=5432, with
POSTGRES_USER=safeops and POSTGRES_DB=safeops. Keep DATABASE_URL consistent with
those values and your local password. Compose publishes the database on
POSTGRES_PORT and the API on PORT, and overrides database connections to db:5432
inside the backend container. POSTGRES_SYNCHRONIZE must remain false.
PostgreSQL data persists in the named pgdata volume.

After changing PostgreSQL credentials, reset the project's volumes so PostgreSQL
initializes the new user and database. This deletes all existing database data
and recreates the backend's dependency volume:

```powershell
docker compose --env-file .env down --volumes
docker compose --env-file .env up -d --build
```

- Health: http://localhost:3001/api/v1/health (executes SELECT 1)
- Swagger: http://localhost:3001/api/docs
- OpenAPI JSON: http://localhost:3001/api/docs-json
- Logs: `docker compose logs --tail=50 backend`

To run Node locally: `docker compose up -d db`, then `pnpm start:dev`.
Stop the Compose backend first if port 3001 is already occupied.
When PowerShell blocks pnpm.ps1, use `pnpm.cmd` or `corepack.cmd pnpm`.

## Verification

```powershell
pnpm lint
pnpm build
pnpm test
pnpm test:e2e
```

E2E starts the actual application and queries the database configured in .env.
It also simulates a query failure to verify the 503 error contract.

## Database tools

```powershell
pnpm migration:generate src/database/migrations/Name
pnpm migration:run
pnpm migration:revert
pnpm seed
```

Run the initial migration on a development database before running the demo seed.
The migration creates all 12 tables from the [ERD](../docs/03-database/erd.md).
The seed inserts five incident types, five units and eleven accounts. Running it
again preserves existing records. Demo seeding is disabled in production.
Keep `synchronize` disabled and use a disposable database when testing rollback.

## Production image

```powershell
docker build --target production -t safeops-backend:production .
docker run --rm --env-file .env -e NODE_ENV=production -p 3001:3001 safeops-backend:production
```

Supply DATABASE_URL with a host reachable from the container; localhost in a
container refers to itself. The production stage runs compiled JS as user node.
