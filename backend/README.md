# SafeOps Base Backend

## E9 — Statistics, simulator and Golden Flow

Read-only statistics endpoints are implemented under `/api/v1/statistics`:
`overview`, `incidents-by-type`, `incidents-timeline`, `sla-breached` for
OPERATOR/COMMANDER/ADMIN, and `response-times` for COMMANDER/ADMIN only.
REPORTER/RESPONDER are denied. Overview is point-in-time; other endpoints accept
`period=day|week|month` (default week, 1/7/30 Vietnam calendar days including today).
Empty averages/rates are null, daily timeline includes zero days, and deleted
business rows are excluded. See API Contract §4.6 for exact cohorts, two SLA clocks,
backlog flags and false-alarm proxy; these endpoints never mutate SLA or emit events.

From this directory on a demo/test backend with ALERT_API_KEY configured:

```powershell
pnpm.cmd simulate --help
pnpm.cmd simulate --base-url http://localhost:3001 --count 10 --interval-ms 1000 --mode sequential
pnpm.cmd simulate --base-url http://localhost:3001 --count 5 --interval-ms 1000 --mode random
pnpm.cmd test:e9:isolated
```

The simulator writes synthetic AUTOMATED Alerts over the API, never logs the key,
does not retry failed POSTs or auto-dispatch, and stops on 401/429/non-201. It does
not clean up committed demo data. The isolated runner uses only disposable
PostgreSQL 16 and runs real migrations/HTTP/Socket regressions, including E9
statistics, the full report-to-close workflow and the actual simulator CLI.
It does not remove development volumes. Full acceptance matrix, safety guards and
remaining FE/review handoff: [E9 verification](../docs/07-testing/epic9.md).

## E8 — Personal notifications and SLA (15/12/2026)

All five authenticated roles can use `GET /api/v1/notifications?page=1&limit=20&isRead=false`,
`GET /api/v1/notifications/unread-count`, `PATCH /api/v1/notifications/:id/read`,
and `POST /api/v1/notifications/mark-all-read`. Scope always comes from the current
JWT user. Pagination is newest first; unread count returns `{count}`; mark-all
returns `{updatedCount}`. See API Contract §4.7 for envelopes and errors.

The existing notification listener now covers all seven notification types.
SLA flags and their personal notifications commit together; only then are
`sla.breached` (Operator/Commander rooms) and `notification.created` (user room)
sent. Repeated/concurrent scans do not duplicate a breach, and failed INSERTs
roll back the flag for retry. Reporter links point to owned Alert IDs.

Set `SLA_CHECK_INTERVAL_SECONDS` (default 30) before starting the backend.
The Nest cron scheduler wakes every second and scans only when that interval
has elapsed, with overlapping ticks disabled. SLA limits are the two clocks
in requirements §5.2: confirmation and first dispatch. Null Alert priority uses
MEDIUM; soft-deleted/terminal/stopped clocks are excluded and reopen retains
the original timestamps and flags. No migration is required. REST Alert/Incident
lists expose their persisted breach timestamps for badges after reload.

Run `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm test:e8:isolated` in backend.
The last command creates/removes its own disposable PostgreSQL 16 container;
it includes real JWT/HTTP/Socket.IO, transaction/concurrency and cron tests.
Ordinary test apps disable automatic cron to keep business fixtures deterministic;
the E8 scheduler test explicitly starts a real cron with a one-second interval.
Frontend integration and review/merge remain separate acceptance steps.

## E6 — Dispatch engine (13/12/2026)

S6.1–S6.4 adds the authenticated Dispatch API on the existing E4/E5 schema:

| Method | Route (prefix `/api/v1`)                               | Role                                        |
| ------ | ------------------------------------------------------ | ------------------------------------------- |
| POST   | `/dispatches`                                          | OPERATOR, COMMANDER                         |
| GET    | `/dispatches/my-tasks?page=1&limit=20&status=ASSIGNED` | RESPONDER, current Unit only                |
| GET    | `/dispatches/:id`                                      | OPERATOR, COMMANDER, RESPONDER of that Unit |
| POST   | `/dispatches/:id/accept`, `/decline`                   | RESPONDER of that Unit                      |
| POST   | `/dispatches/:id/en-route`, `/on-scene`, `/done`       | RESPONDER of that Unit                      |
| POST   | `/dispatches/:id/cancel`                               | OPERATOR, COMMANDER                         |

Create accepts `{incidentId,unitId,instruction?,incidentVersion?,unitVersion?}`.
Actions accept optional Dispatch `version`; decline/cancel require `reason`.
DONE accepts optional `resultNote` and at most five distinct uploader-owned
UUIDv7 `attachmentIds`. The optional version policy was selected by the user.
Without supplied versions, row locks and conditional version updates still
serialize mutations. Wrong supplied versions return 409 CONCURRENT_MODIFICATION.

Dispatch views return `allowedActions`, safe Incident/Unit summaries, progress
timestamps and evidence. Completed tasks remain readable to the current Unit;
the separate E4 Incident read scope still requires an active command. No Reporter
phone, password/hash or raw account entities are returned. Assignment rechecks
AVAILABLE under the Unit lock; E5 suggestions are only a snapshot.

The producer locks INCIDENT → existing DISPATCH → UNIT (there is no Dispatch row
to lock before creation), writes audit using the caller manager, and recomputes
Incident with the existing pure state helper. Unit BUSY/release, first timestamps,
status/version and evidence all commit or roll back together. Decline does not
redispatch; DONE does not close the Incident. Reopen keeps historical commands
and first timestamps/SLA; recomputation occurs only on a later Dispatch mutation.

Only after commit, E6 publishes assignment/update/Unit/Incident signals and the
existing notification listener persists assignment, decline, resolved and recall
notifications before notification.created. This supplies E6 routing/notifications;
Alert/SLA producers and E8 notification read APIs remain separate. Post-commit
listener errors are logged without reporting a false rollback; there is no outbox.

DONE resolves image metadata from the uploader's private R2 object; client paths
or metadata are never accepted. The existing GET /uploads/:id additionally serves
linked Dispatch evidence to OPERATOR/COMMANDER or a current member of the owning
Unit. Original uploader access is retained. Soft-deleted Dispatches grant no extra
access. R2 errors abort DONE before business writes. No new table/migration is needed.

Run `pnpm lint`, `pnpm test` and `pnpm build` from backend.
The new E6 test files and test script remain local and are excluded from this
delivery at the user's request. The existing upload HTTP test includes only the
mock setup needed for its new dependency. Local integration verification uses the
shared disposable PostgreSQL 16 runner with real REST/JWT/Socket.IO and simulated
R2 storage. Full Alert-origin Golden Flow and frontend acceptance remain separate.

## E5 — Units and suggestions (13/12/2026)

S5.1–S5.3 are implemented on `feature/e5-units`: paginated/filterable Unit
directory, create/detail/update, shift/location changes with expected versions,
and specialty-first Haversine suggestions. The existing E0 schema is reused.
See [E5 acceptance and role matrix](../docs/07-testing/epic5.md) and API Contract
§3.6 for request/response fields, null coordinates and `allowedActions`.

RESPONDER may read and change shift/location only for their own Unit. ADMIN
can manage directory information but cannot change shift/location; COMMANDER
can change shift but cannot change metadata/location. BUSY or active Dispatches
block shift changes. Metadata PATCH cannot bypass the separate location route.
`unit.updated` is published only after commit through the existing SOC listener.

`pnpm test:e5:isolated` reuses the existing shared E4 runner for E0–E5 on disposable PostgreSQL 16 and cleans up its
own container. Current evidence: 52 unit tests and 121 HTTP/Socket/Audit tests
PASS. Review/merge and E6 Dispatch producers remain separate handoffs.

## E4 — Incident lifecycle and immutable audit (12/12/2026)

Backend S4.1–S4.5 is implemented locally, with real PostgreSQL/HTTP/Socket tests.
Review/merge and frontend acceptance are still pending; this is not a claim of
completed E3/E6/E8 or the end-to-end system Golden Flow. No new schema, entities,
dependencies or production test routes are required. Apply the existing E0 migration.

All routes below use `/api/v1`, Bearer authentication and the global response envelope.

| Method | Route                     | Role / result                                                                |
| ------ | ------------------------- | ---------------------------------------------------------------------------- |
| GET    | `/incidents`              | All five roles, scoped/filterable/paginated                                  |
| POST   | `/incidents`              | OPERATOR/COMMANDER; 201 NEW                                                  |
| GET    | `/incidents/:id`          | Scoped detail, BR-09, attachments, dispatches, allowedActions                |
| PATCH  | `/incidents/:id`          | OPERATOR/COMMANDER; core fields + required version                           |
| PATCH  | `/incidents/:id/priority` | OPERATOR/COMMANDER; priority + reason + required version                     |
| POST   | `/incidents/:id/confirm`  | OPERATOR/COMMANDER; NEW to CONFIRMED                                         |
| POST   | `/incidents/:id/close`    | OPERATOR/COMMANDER; RESOLVED to CLOSED, resolutionNote required              |
| POST   | `/incidents/:id/cancel`   | OPERATOR/COMMANDER; cancel all active dispatches atomically, reason required |
| POST   | `/incidents/:id/reopen`   | COMMANDER only; RESOLVED/CLOSED to CONFIRMED, reason required                |
| GET    | `/incidents/:id/logs`     | SOC/ADMIN or actively assigned RESPONDER; not REPORTER                       |

Create accepts `title`, `incidentTypeId`, `priority`, numeric `latitude`/`longitude`,
optional `description`/`locationDescription`; it never accepts status, reporter,
code or creator from the client. List accepts page/limit, status, priority, typeId,
search and ISO startDate/endDate. REPORTER scope includes owned confirmed/merged
Alerts. RESPONDER scope requires an active dispatch for the current unitId. ADMIN
is read-only. Phone is only visible to OPERATOR/COMMANDER in detail, never list.

Core edits and priority changes are blocked after RESOLVED. Version mismatch is
409 CONCURRENT_MODIFICATION, wrong state 409 INVALID_TRANSITION, missing reason
or close result 422 REASON_REQUIRED/RESOLUTION_REQUIRED. Fields with wrong types
or unknown fields fail validation with 400. Actions accept optional expected version;
row locking still serializes them. Daily codes use a transaction advisory lock,
Asia/Ho_Chi_Minh and the existing unique index, including soft-deleted codes.

Cancellation is coordinated in `modules/incident-workflows/`, not by injecting
Dispatch repositories into Incidents. It locks INCIDENT, then all active Dispatches
by id, then Units by id; terminal dispatches are untouched and units with another
active command remain BUSY. Narrow adapters provide E4 reads/release/cancel only,
not a new E6/Unit CRUD API. Reopen retains first timestamps, SLA flag and old commands.

E4 publishes incident.created/updated, dispatch.updated and unit.updated after commit.
RealtimeListener maps minimal payloads to documented rooms, not global broadcasts.
The small IncidentNotificationsListener persists CLOSED reporter notifications and
cancelled-command responder notifications before notification.created. It does not
implement the rest of E8. Post-commit listener failures are logged without pretending
the business transaction rolled back; there is no durable outbox/replay. REST refresh
is still necessary after reconnect. R2 serving/linking from future Alert/Dispatch
workflows and frontend wiring remain their own handoffs.

### Transaction-aware E3/E6 integration

`IncidentLogsModule` exports `IncidentLogsService.record(manager, input)`.
Use the caller's active EntityManager; the writer only INSERTs UUIDv7 logs and
propagates failures. `actorId: null` means SYSTEM; fields are `fromValue`/`toValue`.
The Timeline controller authorizes scope before calling the internal reader.

```typescript
await dataSource.transaction(async (manager) => {
  // Apply business changes using this same manager, then:
  await incidentLogs.record(manager, {
    incidentId,
    actorId: currentUser.id,
    action: LogAction.STATUS_CHANGED,
    fromValue: 'NEW',
    toValue: 'CONFIRMED',
  });
});
// Publish domain events only after the transaction promise succeeds.
```

For E3 confirm, `IncidentsService.createFromAlert(manager, dto, actor, {alertId,
reporterId})` creates CONFIRMED with audit and returns `{item,event}` without
opening/committing a nested transaction or emitting. E3 must validate and lock NEW
Alert, update its pointer/attachments using the same manager, then publish the
returned event only after outer COMMIT. Only OPERATOR may use this internal port.
Dispatch producers reuse `IncidentLogsService`, `IncidentCodeService` where needed,
and the state helpers; this E4 change does not expose Dispatch progress endpoints.

Example bodies (use your own Bearer access token in your HTTP client; no real tokens here):

```http
POST /api/v1/incidents
Content-Type: application/json

{"title":"Example incident","incidentTypeId":"<active-type-uuid>","priority":"HIGH","latitude":10.7,"longitude":106.6}

POST /api/v1/incidents/<id>/confirm
Content-Type: application/json

{"version":1}

PATCH /api/v1/incidents/<id>/priority
Content-Type: application/json

{"version":2,"priority":"CRITICAL","reason":"Risk increased"}

POST /api/v1/incidents/<id>/cancel
Content-Type: application/json

{"reason":"Report verified as invalid"}
```

### Verification

Run `pnpm lint`, `pnpm test`, `pnpm build` for static/unit checks. For real DB
regressions, start Docker Engine and run `pnpm test:e4:isolated` from `backend/`.
It creates its own PostgreSQL 16 container on a random loopback port, generates
test-only credentials, applies real migrations, runs all HTTP/Socket/Audit tests,
and removes only that invocation's test container. It does not use or clear dev
data. Set `DOCKER_BIN` if Docker CLI is not on PATH or in its default Windows
per-user installation. The image is `postgres:16-alpine`.

`pnpm test:e2e` is also available for a manually provisioned **dedicated** migrated
test database. Configure the required env and `SAFEOPS_E1_TEST_ISOLATED=1` plus
`SAFEOPS_E4_TEST_ISOLATED=1`; never point it at a development database. Prefer the
isolated runner above. Schema/locking/scope tests use real PostgreSQL; fixtures seed
Dispatch states because the E6 API is not part of this change. See API Contract §4.3
for the explicit E4 decisions and backend-plan for current evidence/status.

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

## Password management extension — S1.6 / S2.4

Run `pnpm migration:run` on your verified development database before starting the new backend. The new migration adds `users.password_version` and `password_reset_tokens`; `synchronize` stays false. Review/backup and run migrations through your deployment process for production; no live database was migrated by this task.

All roles can use `/change-password`; `/forgot-password` and `/reset-password` are public. Admin user management offers reset after entering the acting Admin's current password. Password changes invalidate access JWTs, refresh tokens, pending reset tokens and connected Sockets. Login is required again. Existing JWTs without `pv` remain valid only for accounts with password_version=0.

No email provider has been configured yet. Fill `PUBLIC_APP_URL`, `SMTP_HOST`, `SMTP_PORT` (587 STARTTLS or 465 TLS), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` in your private environment, using `.env.example` as a template. HTTPS is required for PUBLIC_APP_URL with SMTP in production. Never commit credentials. SMTP uses Nodemailer with mandatory encryption and certificate validation. See [Nodemailer SMTP](https://nodemailer.com/smtp).

Until SMTP is configured, forgot-password returns 503 for every address. Once configured, it returns the same 202 acceptance for existing/missing/disabled accounts and does not report delivery success. One-time recovery links expire in 15 minutes; requesting again replaces the old link after a 60-second cooldown. Email delivery is asynchronous after DB commit, with a generic failure log and no durable retry; users can request again after cooldown. Only token digests are stored. Links use a URL fragment, cleared by the client and never placed in browser storage.

Docker development containers keep their own node_modules volume. After dependency changes, restarting an old container alone does not install new packages: run `docker compose exec backend pnpm install --frozen-lockfile`, then `docker compose restart backend` from `backend/`. If TypeScript reports a missing module, the container can remain Up while no HTTP server is listening. Apply pending migrations on the verified development DB using `docker compose exec backend pnpm migration:run`; check `/api/v1/health` afterwards. Keep the database volume intact.

Verification: `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e9:isolated`. The isolated runner clears SMTP settings and password tests replace only mail transport, while PostgreSQL/HTTP/JWT/Socket remain real. Actual SMTP delivery requires separate integration acceptance.

## Production image (commands)

```powershell
docker build --target production -t safeops-backend:production .
docker run --rm --env-file .env -e NODE_ENV=production -p 3001:3001 safeops-backend:production
```

Supply DATABASE_URL with a host reachable from the container; localhost in a
container refers to itself. The production stage runs compiled JS as user node.
