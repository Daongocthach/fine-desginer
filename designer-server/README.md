# FINE Designer Server

NestJS backend for FINE Designer. This first version provides PostgreSQL persistence, Prisma CRUD APIs, JWT authentication, project authorization, and Swagger documentation. Live tag values are pushed over a WebSocket (`/api/tag-values/ws`) from OPC UA subscriptions. Gateway communication, alarms, trends, and history are intentionally out of scope.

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
