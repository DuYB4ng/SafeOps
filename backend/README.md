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

## E1 Auth & RBAC

Run the E0 migrations before starting Auth (`pnpm migration:run`). No E1 schema
migration or replacement entities are required. Auth uses the E0 User,
RefreshToken and UserRole definitions. JWT and Passport packages stay on major
11 to match NestJS 11 and the CommonJS/Jest toolchain.

| Endpoint (prefix `/api/v1`) | Authentication                | Result                                         |
| --------------------------- | ----------------------------- | ---------------------------------------------- |
| POST `/auth/register`       | Public                        | 201 safe REPORTER profile                      |
| POST `/auth/login`          | Public                        | 200 accessToken, refreshToken, expiresIn, user |
| POST `/auth/refresh`        | Refresh token in JSON body    | 200 rotated token pair                         |
| POST `/auth/logout`         | Bearer + refreshToken in JSON | 200 `{loggedOut:true}`                         |
| GET `/auth/me`              | Bearer                        | 200 current safe own profile                   |

Example requests (replace placeholders; never commit real credentials/tokens):

```text
POST /api/v1/auth/register
{"email":"reporter@example.test","password":"<8-to-72-byte-password>","fullName":"Example Reporter"}

POST /api/v1/auth/login
{"email":"reporter@example.test","password":"<same-password>"}

GET /api/v1/auth/me
Authorization: Bearer <accessToken>

POST /api/v1/auth/refresh
{"refreshToken":"<current-refreshToken>"}

POST /api/v1/auth/logout
Authorization: Bearer <new-accessToken>
{"refreshToken":"<new-refreshToken>"}
```

All responses use the global envelope. Auth never returns passwordHash or raw
entities. Login failures (including locked/deleted users) use the same 401.
Refresh uses an opaque 32-byte random token, SHA-256 storage, and a PostgreSQL
row lock in one transaction. Exactly one concurrent refresh can consume a token.
Insertion failure rolls back the old token's revocation. Logout is scoped to the
current owned refresh token, including idempotent repeat/expired own tokens.

Access JWT defaults to 15 minutes; refresh defaults to 7 days, both configurable.
`JWT_REFRESH_SECRET` remains in config for compatibility but opaque refresh tokens
do not use it. Logout does not invalidate existing access JWTs before expiry.
JwtStrategy reloads current role/unitId/isActive from DB, so locking or changing
roles is reflected on subsequent REST calls. Resource own/unit scope belongs in
business services; ADMIN has no implicit bypass. Public only skips JWT, not rate
limits or an explicitly attached ApiKeyGuard. Health and Swagger remain public.

UsersService normalizes new email and searches legacy email case-insensitively;
ambiguous legacy accounts fail login. E2 writers must reuse this canonical policy.
The existing E0 email index is case-sensitive: global enforcement for writers
outside UsersService requires a coordinated BE1 index migration. E1 does not
rewrite the initial migration or legacy user data.

Next.js already stores the refresh token in its HttpOnly cookie and sends it to
Nest in JSON. Nest returns refreshToken to that server proxy, not as a new cookie
policy. Frontend registration wiring and proxy error-field alignment remain FE
handoffs; Socket.IO Gateway/disconnect is E7. No frontend files were changed.

### Isolated E1 verification

```powershell
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

`test:e2e` (alias `test:e1:isolated`) requires a running Docker daemon. It creates
a disposable PostgreSQL 16 container on a random loopback port with temporary
credentials, runs actual migrations, then Jest HTTP tests and base Health/Swagger
regressions. Auth tests listen on a real ephemeral HTTP port. The runner removes
only its own container, including on failure; it never resets dev volumes. Do not
set SAFEOPS_E1_TEST_ISOLATED manually to run tests against a development database.
Boundary fixture routes exist only in the test module, not the production app.

## Production image (commands)

```powershell
docker build --target production -t safeops-backend:production .
docker run --rm --env-file .env -e NODE_ENV=production -p 3001:3001 safeops-backend:production
```

Supply DATABASE_URL with a host reachable from the container; localhost in a
container refers to itself. The production stage runs compiled JS as user node.
