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
```

E2E specifications remain in `test/`. The automatic disposable-database runners
have been removed; see the dedicated-database setup below before running them.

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

## S3.1 Evidence uploads

Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME`
in the backend environment to enable evidence uploads. Use a private Cloudflare
R2 bucket with a token scoped to read and write objects in that bucket. Disable
public access on the bucket. Backend delivery does not use `R2_PUBLIC_URL`.
Without R2 configuration, the uploads API returns 503 and the other modules
can start.

Send one JPEG, PNG, or WebP (up to 5 MiB) as the multipart field `file` to
`POST /api/v1/uploads` with an access token. The response includes the upload
ID and `filePath`. Fetch that path with the same account's access token to
receive the image. The upload path is reserved for the uploader. The API
for each consuming resource will enforce its own attachment permissions.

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

### E2E verification with a dedicated database

Provision a separate PostgreSQL 16 database used only for E2E. In the test
terminal, set `NODE_ENV=test`, the `POSTGRES_*` connection variables and, if
present, `DATABASE_URL` to that database. Provide the JWT secrets, `ALERT_API_KEY`
and `CORS_ORIGIN` required by `.env.example`; keep `POSTGRES_SYNCHRONIZE=false`.
Set `THROTTLE_LIMIT=10000` and `THROTTLE_TTL_MS=60000` for the regression suite.

After confirming the connection points to the dedicated database, run from `backend/`:

```powershell
pnpm migration:run
$env:SAFEOPS_E1_TEST_ISOLATED = '1'
pnpm exec jest --config test/jest-e2e.json --runInBand
Remove-Item Env:\SAFEOPS_E1_TEST_ISOLATED
```

Jest starts the actual application on ephemeral HTTP ports and runs the E0/E1/E2
and Socket.IO regressions, including the 503 error contract. Database provisioning
and cleanup are manual. Never use the development database for this suite.
Boundary fixture routes exist only in the test module, not the production app.

## E2 Admin API handoff

Postman acceptance collection and manual setup instructions:
[postman/README.md](postman/README.md). Import the collection and environment
template into Postman against a separately configured test backend with the
existing E0 migration/seed and the real E1 login flow.

E2 reuses the E0 schema and E1 authentication. No migration or schema reset is
needed; run the existing migrations and seed on a development database as above.
Request DTOs are available in Swagger at `/api/docs`; the full payload and error
contract is in [API contract sections 3.2–3.3](../docs/04-api/api-contract.md).

All `/users` endpoints require an ADMIN access token:

- `GET /api/v1/users?page=1&limit=20&role=RESPONDER&isActive=true&search=name`
  returns the standard paginated envelope. Search matches name/email literally,
  ignoring case. Defaults: page 1, limit 20; maximum limit 100.
- `GET /api/v1/users/unit-options` returns `{id,name,type}[]` for the unit picker.
  This is only an E2 lookup, not the E5 units management API.
- `POST /api/v1/users` creates an internal account; `GET/PATCH /users/:id` reads
  or changes its profile. Profile PATCH accepts only fullName, phone and unitId.
- `PATCH /api/v1/users/:id/role` changes role/unit; `PATCH /users/:id/status`
  accepts `{ "isActive": false }` or true. Self-lock is rejected with 422.

Example create body (substitute an actual unit UUID, never a token or hash):

```json
{
  "email": "responder@example.test",
  "password": "Example-only-123!",
  "fullName": "New responder",
  "role": "RESPONDER",
  "unitId": "<unit UUID from /users/unit-options>"
}
```

RESPONDER requires a unit that exists and is not soft deleted; all other roles
require a null/omitted unit. Email is normalized by the same UsersService used by
E1 registration; duplicates return 409 EMAIL_ALREADY_EXISTS. Passwords use bcrypt
10, with the E1 minimum of 8 characters and maximum of 72 UTF-8 bytes. No password,
hash or refresh-token information is returned in account-management responses.

`GET /api/v1/incident-types` is available to all authenticated roles and returns
active types. ADMIN can request `?includeInactive=true` or `?isActive=false`.
POST/PATCH and DELETE require ADMIN; DELETE returns 204 and only sets isActive
to false. PATCH with isActive true reactivates the same record. Default ordering
is displayOrder, code, id; suggestedUnitTypes retains the exact supplied order.

S2.3 rejects NUL (U+0000) in names/descriptions with 400 VALIDATION_FAILED on
POST/PATCH. Description null clears the text; an empty suggestedUnitTypes array
clears recommendations. Codes remain unique across active and inactive types.
Concurrent duplicate creates or renames return 409 INCIDENT_TYPE_CODE_EXISTS
without partially applying other fields. Repeated DELETE returns 204 and keeps
existing alert/incident references; reactivation uses the same ID. Swagger lists
field limits and the ordered, unique unit-type array contract.

```json
{
  "code": "FIRE_RESPONSE",
  "name": "Fire response",
  "suggestedUnitTypes": ["FIRE_FIGHTING", "SECURITY", "MEDICAL"],
  "displayOrder": 1
}
```

Session revocation and the account mutation commit in one transaction. Login and
refresh lock the same account before issuing tokens, preventing a concurrent
refresh from escaping an E2 role change or account lock. A responder unit change
also revokes sessions because it changes the scope of future socket rooms.
Unlocking does not reactivate revoked refresh tokens. E1 JWT validation continues
to read the current role/unit/status from the database on each REST request.

S2.2 accepts uppercase and lowercase UUIDs as the same identity. Self-lock checks
use the account loaded under the transaction lock and always return
`422 SELF_LOCK_FORBIDDEN` for the current admin. Session events use the database
user ID so uppercase URL parameters still disconnect the correct socket rooms.
Unit IDs are resolved to their database form before comparison: resubmitting the
same role/unit, including an uppercase unitId, does not revoke sessions or emit
a scope change. Setting an already active account to active also preserves its
sessions. Regression tests cover rejected self-lock without mutation, canonical
event routing, and retained refresh tokens for unchanged permissions.

After commit, E2 publishes `DomainEvents.USER_SESSIONS_INVALIDATED`
(`user.sessions-invalidated`) through EventEmitter2 with only eventId, occurredAt,
userId and reason (ROLE_CHANGED, ACCOUNT_LOCKED or UNIT_CHANGED). The separate
RealtimeModule now subscribes and disconnects `user:{userId}` through the S7.1
Gateway. It reuses E1 JWT validation, joins server-selected rooms, and expires
sockets with their access token. Frontend SocketProvider handles expiry through
E1 refresh and logs out on E2 invalidation. See [socket setup and acceptance](postman/SOCKET.md)
for configuration and `socket:watch`. Business event
routing S7.2 remains separate work.

Use the dedicated-database setup above for E2 HTTP/PostgreSQL tests and all
E0/E1 regressions. The frontend Epic 2
screens remain a separate handoff; no frontend story is marked complete here.

## Production image (commands)

```powershell
docker build --target production -t safeops-backend:production .
docker run --rm --env-file .env -e NODE_ENV=production -p 3001:3001 safeops-backend:production
```

Supply DATABASE_URL with a host reachable from the container; localhost in a
container refers to itself. The production stage runs compiled JS as user node.
