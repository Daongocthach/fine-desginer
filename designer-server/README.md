# FINE Designer Server

NestJS backend for FINE Designer. This first version provides PostgreSQL persistence, Prisma CRUD APIs, JWT authentication, project authorization, and Swagger documentation. Live tag values are pushed over a WebSocket (`/api/tag-values/ws`) from OPC UA subscriptions; the connection browser gets raw node values over a separate socket (`/api/datasource-nodes/ws`). Gateway communication, alarms, trends, and history are intentionally out of scope.

## Local setup

```bash
cp .env.example .env
pnpm install
docker compose up -d postgres redis
pnpm prisma:generate
pnpm prisma:deploy
pnpm prisma:seed
pnpm start:dev
```

For an existing database initialized by `database/migrations/001_initial_schema.sql`
and not yet tracked by Prisma, preserve its data and baseline it once:

```bash
pnpm prisma db execute --file prisma/existing-schema-upgrade.sql --schema prisma/schema.prisma
pnpm prisma migrate resolve --applied 20260916000000_init
pnpm prisma:seed
```

For future schema changes in development, create a migration with
`pnpm prisma:migrate --name <change_name>`. In deployment, use
`pnpm prisma:deploy`.

Open Swagger at http://localhost:3000/api/docs and health at http://localhost:3000/api/health.

## Publish, Runtime builds, export and import

Publishing creates an immutable release (`project_publications`) and queues
its Runtime build; the release is the job (`QUEUED → BUILDING → READY | FAILED`).
Runtime keeps serving the current release until the new one is `READY`, and
publishing never starts the project. Releases published before this feature
are `LEGACY`: still served (shared Runtime template) and buildable later.

**Runtime template.** Build it once per deployment in `designer-web`
(`npm run build:runtime` → `dist-runtime/`) and point `RUNTIME_TEMPLATE_DIR`
at it. Without it, builds fail with a clear error and runtime keeps the
previous release.

**Storage** (relative paths resolve from `designer-server/`):

```text
<RELEASE_STORAGE_DIR>/<projectId>/<releaseId>/
  manifest.json   package format, release, Runtime version, sha256 of every file
  dist/           Runtime + media of the release (the only part served over HTTP)
  project/        design data, components, code, translations, tags, assets (for import)
<RELEASE_WORK_DIR>/imports/<importId>/   uploaded packages being imported (1 h)
```

**Worker.** In-process, backed by the release rows: claims with
`FOR UPDATE SKIP LOCKED`, holds a 30 s lease renewed while building, builds in a
staging folder, verifies the files against the manifest, moves the folder in one
rename and then marks it `READY` (and active) in a short transaction. Expired
leases (server stopped) are requeued, then `FAILED` after
`RELEASE_BUILD_MAX_ATTEMPTS`. A newer publish or a rollback clears
`activate_on_ready` of pending builds, so an older job never replaces the active
release. Settings: `RELEASE_WORKER_ENABLED`, `RELEASE_BUILD_CONCURRENCY`
(per instance), `RELEASE_BUILD_TIMEOUT_MS`. Several instances may run the worker.

**Serving** (outside `/api`; route these paths to the server, like `/api` and `/uploads`):

| Path | Content | Cache |
| --- | --- | --- |
| `/runtime/:projectId[/...]` | entry of the active release (any screen route, reload works) | `no-store` |
| `/runtime-releases/:projectId/:releaseId/...` | `dist/` of a READY release | 1 year, immutable |
| `/runtime-template/...` | shared template (LEGACY / never built) | hashed assets immutable |

Permissions stay in the API: the Runtime fetches `/api/runtime/:projectId/publication?releaseId=…`
and writes tags with the same `releaseId`; both answer `409 RELEASE_OUTDATED`
once another release is active, so an open tab shows a reload notice instead of
changing design or writing with another release's rules.

**API**

- `POST /api/projects/:id/publish` → `202` with `release` (QUEUED); poll
  `GET /api/projects/:id/releases/:releaseId`.
- `GET /api/projects/:id/releases`, `POST …/releases/:releaseId/activate` (rollback, READY/LEGACY),
  `POST …/releases/:releaseId/build` (LEGACY/FAILED).
- `GET …/releases/:releaseId/export` (project ADMIN, READY only): ZIP streamed
  from the verified release folder; nothing is written into the release.
- `POST /api/project-imports` (multipart `file`, permission `projects.create`) validates
  the ZIP and returns a preview; `POST /api/project-imports/:importId/commit`
  `{ name, code?, datasourceMappings: [{ sourceId, targetId | null }] }` creates the project;
  `DELETE /api/project-imports/:importId` discards it.

**Packages never contain** credentials or connection configuration (connections
are exported as id/name/type only), accounts, password hashes, members, runtime
users, operational history or sensor data, `node_modules` or server source.

**Import** checks the size (`PROJECT_IMPORT_MAX_BYTES`), number of entries
(`PROJECT_IMPORT_MAX_FILES`) and decompressed size
(`PROJECT_IMPORT_MAX_UNCOMPRESSED_BYTES`), refuses absolute paths, `..`,
links, unlisted files, checksum mismatches, suspicious compression ratios and
unsupported package formats (`422 PACKAGE_UNSUPPORTED_VERSION`). Nothing from
`dist/` is extracted or served; images are re-encoded. The new project gets new
ids everywhere (screens, nodes, components, tags, code, assets, roles,
translations), is `STOPPED`, unpublished, has the importer as ADMIN and runtime
access reset to designer accounts. Ids found inside custom code are reported,
never rewritten. Any error rolls back the transaction and removes written files.

**Tests.** `pnpm test:e2e` runs with a temporary storage folder
(`test/e2e-env.ts`). The release suite needs a local database whose name ends
with `_test`:

```bash
RELEASE_E2E=1 DATABASE_URL=postgresql://…/fine_designer_release_test pnpm test:e2e -- releases
```

## OPC UA simulator

Development starts a real anonymous OPC UA server by default at
`opc.tcp://127.0.0.1:4840/UA/FineSimulator`. Configure it with the
`OPC_UA_SIMULATOR_*` environment variables or disable it with
`OPC_UA_SIMULATOR_ENABLED=false`. Production keeps it disabled unless enabled
explicitly.

The `FineSimulator` object exposes these nodes:

- `ns=1;s=Temperature`, `Pressure`, `Speed`, and `Flow`: changing Double values.
- `ns=1;s=Running` and `Alarm`: changing Boolean values.
- `ns=1;s=Counter`: increasing UInt32 value.
- `ns=1;s=Setpoint`: writable Double value from 0 to 100.

Create an `OPC_UA` datasource with the endpoint above, then use Browse to import
the nodes. Standard OPC UA clients can read and subscribe to the same endpoint.

## Live tag value performance test

```bash
# Whole pipeline in one process (no database/login): real OPC UA server with
# 10k nodes -> subscription -> store -> WebSocket -> 20 clients
pnpm bench:tag-values --tags=10000 --clients=20 --duration=30 --compare-http

# Variants: --polling (no OPC UA subscription), --redis=redis://127.0.0.1:6379,
# --max-p95-ms=1000 (exit 1 when slower), --json=result.json

# Against the running API and a real project
BENCH_USERNAME=... BENCH_PASSWORD=... pnpm bench:tag-values --mode=e2e \
  --project=<project-uuid> --clients=20 --server-pid=$(lsof -ti tcp:3000 -sTCP:LISTEN)
```

It reports snapshot time and size, deltas and values per client, JSON and
compressed wire bandwidth, latency from the source change to the client
(p50/p95/p99), CPU, memory and event-loop delay. All options are listed at the
top of `scripts/tag-values-benchmark.ts`.

## Authentication

- Access tokens expire after 15 minutes by default and are sent with `Authorization: Bearer <token>`.
- Refresh tokens are random opaque values stored only in an `HttpOnly` cookie; PostgreSQL stores their SHA-256 hashes.
- `POST /api/auth/refresh` rotates the refresh token. Reuse of a consumed token revokes its entire session.
- `POST /api/auth/logout` revokes the current session immediately.
- Set `NODE_ENV=production` and serve over HTTPS to enable `Secure` refresh cookies.

Demo seed logins (local development only):

- Administrator: `admin` / `Admin@123`
- Engineer: `engineer` / `Engineer@123`
- Operator: `operator` / `Operator@123`

The seeded Engineer owns the published `Smart Factory Line` project; the Operator is a VIEW member. Change these passwords outside local development.
