# Design — Project-scoped communication connections (Datasource)

Source requirements: `requirements.md` (same folder). No `design-review.json` existed; this is the first design pass.

## 1. Overview

Every `Datasource` row (OPC UA, simulator, Modbus…) gets a mandatory owner `project_id`. Ownership is enforced at three layers:

1. Database: `datasources.project_id NOT NULL` + FK to `projects` (`ON DELETE CASCADE`), and the existing `tags → datasources` FK is replaced by a composite FK `tags(project_id, datasource_id) → datasources(project_id, id)`. A tag can therefore never point at a connection of another project, whatever the application does.
2. Backend: all connection endpoints move under `projects/:projectId/datasources`, guarded by the existing global `ProjectAccessGuard` + `@ProjectAccess(…, 'project')`, and every service query filters by `{ id, projectId }`. A connection outside the route project returns `404 Datasource not found` (also for system ADMIN).
3. Frontend: every API wrapper, hook, query key and the node-values socket take `projectId`; the global `/connections` page, nav item and `listDatasources` disappear. Management lives only in the designer's Communication tab.

Existing shared connections are migrated by migration `028_project_scoped_datasources` (raw SQL set + identical Prisma runtime migration): the original row stays with the earliest-created project that has tags on it, each other using project gets a full copy with a new id and its tags are repointed, unused connections go to the earliest-created project. Nothing is deleted.

Technology stack (locked, unchanged): PostgreSQL 17 (docker-compose), Prisma 6, NestJS 11 + class-validator, Jest/Supertest (`pnpm` in `designer-server`); React + TypeScript + Vite + TanStack Query + shadcn/ui + Tailwind, Vitest (`npm` in `designer-web`). No new dependencies.

## 2. Database

### 2.1 Target schema

`datasources`:

| Column / object | Definition |
|---|---|
| `project_id` | `UUID NOT NULL` |
| `datasources_project_id_fkey` | `FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE ON UPDATE NO ACTION` |
| `uq_datasources_project_id_id` | `UNIQUE INDEX (project_id, id)` — target of the composite FK from `tags`; also serves `WHERE project_id = …` lookups |
| `idx_datasources_project_name` | `INDEX (project_id, name, id)` — list per project ordered by name |
| `idx_datasources_external_id` | kept |
| `idx_datasources_name` | dropped (superseded by `idx_datasources_project_name`; only served the removed global ordered list). Dropping an index loses no data. |

`tags`:

| Object | Change |
|---|---|
| `tags_datasource_id_fkey` | dropped |
| `tags_project_id_datasource_id_fkey` | `FOREIGN KEY (project_id, datasource_id) REFERENCES datasources(project_id, id) ON DELETE CASCADE ON UPDATE NO ACTION` |
| `idx_tags_datasource_id`, `idx_tags_project_datasource_name`, `uq_tags_project_datasource_external_id` | unchanged (the latter two lead with `project_id, datasource_id`, so cascades from `datasources` are indexed) |

Cascade paths after the change: `projects → datasources → tags → widget_bindings` and `projects → tags` (existing). Postgres accepts both paths.

### 2.2 Uniqueness decision

Name and endpoint uniqueness stay application-level (`DatasourcesService.assertConnectionUnique`), now filtered by `projectId`. No `name_key` column / DB unique index is added. Reasons:

- Endpoint uniqueness depends on parsing `config` JSON (`endpoint | endpointUrl | url`, URL normalization) and cannot be expressed as an index without a generated column that duplicates TypeScript logic.
- Names were only application-unique before; legacy rows (pre-019 gateways) may contain normalized-name duplicates. A DB unique index could make migration 028 fail on real data. Application-level checks cannot fail the migration.
- Copies made by the migration keep the original name; each project receives at most one copy of a given original, so the migration itself never creates a new duplicate inside a project.

Known limitation (pre-existing, unchanged): check-then-insert is not atomic, so two concurrent creates in the same project could both pass. Backlogged (see §10); the per-project scope makes it less likely than today.

`external_id` remains non-unique (as today).

### 2.3 Migration files

Two files with identical bodies (existing convention, see 019/027):

- `database/migrations/028_project_scoped_datasources.sql` — wrapped in `BEGIN; … COMMIT;`, first line comment `-- Runtime-equivalent migration: designer-server/prisma/migrations/20261012000000_project_scoped_datasources`.
- `designer-server/prisma/migrations/20261012000000_project_scoped_datasources/migration.sql` — same body without `BEGIN/COMMIT`.

The whole logic is a single `DO $$ … $$;` PL/pgSQL block. A `DO` statement is atomic on its own, so the migration is all-or-nothing in both runners (psql with `BEGIN/COMMIT`, and `prisma migrate deploy`) regardless of how the runner handles transactions.

Algorithm (in this order, inside the block):

0. Skip guard: if `datasources.project_id` exists with `is_nullable = 'NO'` and constraint `tags_project_id_datasource_id_fkey` exists → `RAISE NOTICE '028 already applied'; RETURN;`.
1. `ALTER TABLE datasources ADD COLUMN IF NOT EXISTS project_id UUID;`
2. Zero-project edge case: if any `datasources.project_id IS NULL` row exists and `projects` is empty:
   - owner := `SELECT id FROM users ORDER BY (role = 'ADMIN') DESC, created_at, id LIMIT 1`; if none → `RAISE EXCEPTION 'Migration 028: connections exist but no user can own a project for them. Create a user, then re-run.'` (whole block rolls back, nothing changed).
   - Insert a placeholder project `name = 'Kết nối đã chuyển đổi'`, `description = 'Tạo bởi migration 028 để giữ các kết nối dùng chung khi chưa có project nào.'`, `owner_id = owner` (code/status/sizes from column defaults).
   - Insert `project_members (project_id, user_id, permission) = (new, owner, 'ADMIN')`, the four `project_languages` (`vi` default, `en`, `zh-TW`, `zh-CN`, same values as `ProjectsService.create`) and the three default `project_runtime_roles` (`VIEWER`, `OPERATOR`, `SUPERVISOR`, same values as migration 023). No screen (screens are optional for a project).
3. Usage of unowned connections:
   ```sql
   CREATE TEMP TABLE m028_usage ON COMMIT DROP AS
   SELECT u.datasource_id, u.project_id,
          row_number() OVER (PARTITION BY u.datasource_id ORDER BY p.created_at, p.id) AS rn
   FROM (SELECT DISTINCT datasource_id, project_id FROM tags) u
   JOIN projects p ON p.id = u.project_id
   JOIN datasources d ON d.id = u.datasource_id
   WHERE d.project_id IS NULL;
   ```
4. Original row → first user: `UPDATE datasources d SET project_id = u.project_id FROM m028_usage u WHERE u.datasource_id = d.id AND u.rn = 1;`
5. Copies for the other users:
   ```sql
   CREATE TEMP TABLE m028_copies ON COMMIT DROP AS
   SELECT datasource_id AS old_id, project_id, gen_random_uuid() AS new_id FROM m028_usage WHERE rn > 1;
   INSERT INTO datasources (id, project_id, external_id, name, type, status, config, created_at, updated_at)
   SELECT c.new_id, c.project_id, d.external_id, d.name, d.type, d.status, d.config, d.created_at, CURRENT_TIMESTAMP
   FROM m028_copies c JOIN datasources d ON d.id = c.old_id;
   ```
   `gen_random_uuid()` is required (not an md5-derived uuid): `ProjectAccessGuard.uuid()` rejects ids whose version/variant nibbles are not RFC-4122.
6. Repoint each copying project's tags: `UPDATE tags t SET datasource_id = c.new_id FROM m028_copies c WHERE t.datasource_id = c.old_id AND t.project_id = c.project_id;`  
   `widget_bindings` reference tag ids, which do not change, so bindings need no update. `uq_tags_project_datasource_external_id` stays valid because all tags of one project move together from `old_id` to the same `new_id`.
7. Unused connections: `UPDATE datasources SET project_id = (SELECT id FROM projects ORDER BY created_at, id LIMIT 1) WHERE project_id IS NULL;`
8. Assertions (any failure → `RAISE EXCEPTION`, full rollback): no `datasources.project_id IS NULL`; no tag where `tags.project_id <> datasources.project_id`.
9. Constraints/indexes, each guarded by a `pg_constraint` / `IF [NOT] EXISTS` check: `SET NOT NULL`; add `datasources_project_id_fkey`; `CREATE UNIQUE INDEX IF NOT EXISTS uq_datasources_project_id_id`; `CREATE INDEX IF NOT EXISTS idx_datasources_project_name`; `DROP INDEX IF EXISTS idx_datasources_name`; `ALTER TABLE tags DROP CONSTRAINT IF EXISTS tags_datasource_id_fkey`; add `tags_project_id_datasource_id_fkey`.
10. Retire the system permission without deleting it: `UPDATE permissions SET description = 'Không còn dùng: kết nối thuộc từng project và được quản lý theo quyền project (migration 028).', updated_at = CURRENT_TIMESTAMP WHERE code = 'connections.manage';` (row and `role_permissions` kept).

### 2.4 Migration decision and rationale

Decision: the recommended default, with "earliest-created project" (`projects.created_at`, tie-break `projects.id`) as the deterministic owner rule both for the original row of a shared connection and for connections without tags.

- Why keep the original row for one project instead of copying for all: existing ids stay valid for the project with the oldest history (release `package_data` and package exports reference datasource ids/names). Release snapshots of other projects reference tag ids only; tags resolve their connection live from `tags.datasource_id`, so those projects follow their copy automatically.
- Why "earliest-created" rather than "most tags": it depends on immutable data only, so the result does not change if the migration is evaluated at a different moment, and it is trivially explainable to an operator.
- Why unused connections go to the earliest project rather than being copied into every project: copying N unused connections into M projects multiplies clutter and every project would still "see" connections it never chose. One owner keeps them recoverable (an admin can recreate them elsewhere) with no data loss.
- Zero-project edge case: a placeholder project keeps the rows reachable through the normal UI without modelling an extra table (an archive table would either drift from `schema.prisma` or be dropped by the next `prisma migrate dev`). If not even a user exists, the migration aborts with a clear message and changes nothing.

Non-destructive: the migration contains no `DELETE`/`TRUNCATE`; it only adds a column, inserts rows (copies, placeholder project), updates `tags.datasource_id` within the same project, replaces one FK with a stricter one, and drops one redundant index. Row counts of `tags` and `widget_bindings` are unchanged; `datasources` count grows by the number of copies (+0 rows deleted).

Idempotent-safe:

- Atomic: one `DO` block, so a failure leaves the database exactly as before; there are no partial states to re-run from.
- Re-run after success: step 0 returns immediately. Even without step 0, every data step is restricted to `project_id IS NULL` rows (none exist after success) and every DDL step is guarded, so a second run is a no-op.
- Empty database (fresh install / Prisma shadow DB): no rows → steps 2–7 do nothing; DDL still runs, so the shadow DB matches `schema.prisma` (no drift).
- Prisma tracks the migration in `_prisma_migrations`, so `migrate deploy` runs it once; the raw SQL set may be replayed manually and is covered by the points above.

Runtime caches: `TagValueStore`/`TagValueCollector` keys are `datasourceId`; copies have new ids, so values of the original and its copies are never mixed. The OPC UA session pool (`OpcUaClientService.poolKey` = hash of endpoint, security mode/policy, user identity) may share one session between identical copies; that exposes nothing project-specific (same server, same credentials) and is accepted by the requirements.

### 2.5 Prisma schema

```prisma
/// Connection (OPC UA, simulator...) owned by one project. Only that project's
/// tags may use it. Deleting the project or the connection cascades to its tags
/// and their bindings.
model Datasource {
  id         String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  projectId  String   @map("project_id") @db.Uuid
  externalId String   @map("external_id") @db.VarChar(255)
  name       String   @db.VarChar(200)
  type       String   @db.VarChar(50)
  status     String   @default("ACTIVE") @db.VarChar(50)
  config     Json     @default("{}")
  project    Project  @relation(fields: [projectId], references: [id], onDelete: Cascade, onUpdate: NoAction)
  tags       Tag[]
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt  DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  @@unique([projectId, id], map: "uq_datasources_project_id_id")
  @@index([projectId, name, id], map: "idx_datasources_project_name")
  @@index([externalId], map: "idx_datasources_external_id")
  @@map("datasources")
}
```

`Project`: add `datasources Datasource[]`.  
`Tag.datasource`: `@relation(fields: [projectId, datasourceId], references: [projectId, id], onDelete: Cascade, onUpdate: NoAction, map: "tags_project_id_datasource_id_fkey")`. `Tag.project` keeps `fields: [projectId]`.

Consistency check (mandatory in implementation, on a throwaway local DB only): `pnpm prisma:generate`, then `pnpm prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url <throwaway>` must print no difference. Prisma Client is never hand-edited.

### 2.6 Seeds and docs

- `designer-server/prisma/seed.ts`: the demo datasource upsert sets `projectId: project.id`; comment updated.
- `database/seeds/001_demo_data.sql`: `INSERT INTO datasources (id, project_id, …) VALUES (…, v_project_id, …)` (the project is inserted before, `v_project_id` already set); comment "global connection" updated. Seeds are not run.
- `database/docs/database-schema.md` §2.4 rewritten ("Kết nối theo project"): column, FK, cascade, composite FK from tags, per-project application-level uniqueness, indexes list (§ indexes: replace `idx_datasources_name` with `idx_datasources_project_name`, add `uq_datasources_project_id_id`); `tags.datasource_id` row notes the composite FK.
- `database/docs/erd.md`: `PROJECTS ||--o{ DATASOURCES : "owns (CASCADE)"`, `project_id FK` in `DATASOURCES`, section 3 rewritten (ownership, composite FK, migration 028 strategy).
- `database/README.md`: add the `028_project_scoped_datasources.sql` line after 027.

## 3. Backend

### 3.1 Routes and guard

`DatasourcesController` becomes `@Controller('projects/:projectId/datasources')`. `ProjectsController.datasources` (`GET projects/:id/datasources`) and `ProjectsService.datasources` are deleted (same path; the new controller serves it). The global `datasources` routes no longer exist (Nest returns 404).

Enforcement: the global `ProjectAccessGuard` (registered as `APP_GUARD`) with `@ProjectAccess(permission, 'project')`. For `resource = 'project'` the guard uses `params.projectId` first, so the project always comes from the route, never from the body or the datasource row. Non-members get `403 Insufficient project permission`; system ADMIN passes the guard but is still scoped by the service query.

| Method + path (`/api/projects/:projectId/datasources…`) | `@ProjectAccess` | Extra system permission | Service call |
|---|---|---|---|
| `GET /` | VIEW | — | `findAll(projectId)` |
| `POST /` | EDIT | — | `create(projectId, dto)` |
| `GET /:id` | VIEW | — | `findOne(projectId, id)` |
| `PATCH /:id` | EDIT | — | `update(projectId, id, dto)` |
| `DELETE /:id?force=` | EDIT | — | `remove(projectId, id, force)` |
| `GET /:id/usage` | VIEW | — | `usage(projectId, id)` |
| `POST /:id/test-connection` | VIEW | `designer.access` (kept) | `testConnection(projectId, id)` |
| `GET /:id/browse` | VIEW | `designer.access` (kept) | `browse(projectId, id, …)` |
| `POST /:id/read` | VIEW | `designer.access` (kept) | `readNodes(projectId, id, nodeIds)` |

`@Permissions('connections.manage')` is removed everywhere. Both params use `ParseUUIDPipe` (400 on malformed ids; the guard also rejects non-RFC-4122 `:id`/`:projectId` with 400 `Invalid UUID`). Swagger: `@ApiTags('Datasources')`, summaries updated to "project connection".

### 3.2 Not-found vs forbidden convention

- Not a member of `:projectId` (or VIEW member on an EDIT route) → `403 Insufficient project permission` (guard; unchanged convention).
- Member of `:projectId` (or ADMIN), datasource id unknown or owned by another project → `404 Datasource not found` (`NotFoundException('Datasource not found')`, existing message). Never 403, so existence in another project is not revealed.
- ADMIN with a non-existent `:projectId`: `findAll` and `create` call `assertProject(projectId)` → `404 Project not found` (same as `DatabaseConnectionsService.assertProject`); id-based routes simply return `404 Datasource not found`.

### 3.3 `DatasourcesService`

All lookups use a private `findOwned(projectId, id, select)` = `prisma.datasource.findFirst({ where: { id, projectId }, select })`, throwing `NotFoundException('Datasource not found')`. `findUniqueOrThrow` is no longer used.

- `findAll(projectId)`: `assertProject`; `findMany({ where: { projectId }, include: { _count: { select: { tags: true } } }, orderBy: [{ name: 'asc' }, { id: 'asc' }] })` → `toResponse` (redacted config). `projectCount` is dropped from the response. Response gains `projectId`; `_count.tags` keeps its meaning for the Communication tab (this project's tags = all tags now).
- `create(projectId, dto)`: `assertProject`; `assertConnectionUnique(projectId, name, config)`; `create({ data: { projectId, … } })`. `CreateDatasourceDto` does not declare `projectId`, so a client-supplied `projectId` is rejected by the global `ValidationPipe` (`forbidNonWhitelisted`) with 400; ownership can only come from the route. (Stricter than "ignore"; consistent with the global pipe.)
- `update(projectId, id, dto)`: `findOwned` (full row) → unchanged merge logic → `assertConnectionUnique(projectId, name, config, id)` → `update({ where: { id } })` (`projectId` is immutable, so the owned check cannot go stale).
- `remove(projectId, id, force)`: `usage(projectId, id)` → running/published guards on the single owning project (same 409 codes/messages) → `delete({ where: { id } })` → `opcUaClient.release(config)`, `tagValues.clear(id)`, `tagMetadata.invalidate(projectId)`.
- `usage(projectId, id)`: `findOwned`; tags `where: { datasourceId: id, projectId }`. Response shape unchanged (`projects` has 0 or 1 entry), so `DeleteConnectionDialog` keeps working.
- `testConnection`, `browse`, `readNodes`, `opcUaConfig(projectId, id)`: `findOwned` first; protocol errors (400) and OPC UA errors (502 `OPC UA server is unavailable…`) unchanged. Results only contain the requested datasource's id.
- `assertConnectionUnique(projectId, name, config, excludeId?)`: `findMany({ where: { projectId, id: excludeId ? { not: excludeId } : undefined } })`; same 409 messages `Connection name already exists` / `Connection endpoint already exists`.
- New public `releaseConnections(rows: { id: string; config: Prisma.JsonValue }[], projectId: string)`: for each row `opcUaClient.release(config)` and `tagValues?.clear(id)`, then `tagMetadata?.invalidate(projectId)`. Errors per row are caught and logged at `warn` (`Releasing connection <id> failed: <message>`), never thrown (the delete already committed). `DatasourcesModule` exports `DatasourcesService`.

### 3.4 Tags

`TagsService.validateDatasource(projectId, datasourceId)`: `findFirst({ where: { id: datasourceId, projectId }, select: { id: true } })`, else `BadRequestException('Datasource not found')` (existing message/status).

- `create(dto)` / `createBulk(dto)`: pass `dto.projectId` (the guard already authorized the body project for create routes).
- `update(id, dto)`: when `dto.datasourceId` is set, load `tag.projectId` via `prisma.tag.findUniqueOrThrow({ where: { id }, select: { projectId: true } })`, then validate. Missing tag behaves as today (P2025 → existing filter mapping; non-admins already get 404 from the guard).
- The composite FK is the backstop: a race that bypasses the check produces P2003, mapped in `handleCreateError` to the same `400 Datasource not found`.

`tag-list-query.ts`, `hmi/tag-search.service.ts`, `runtime/runtime-access.service.ts`: no code change; they filter tags by `projectId`, so a foreign `datasourceId` yields an empty result (asserted by tests). `ProjectsService.tagSummary`: the datasource-name lookup adds `projectId: id` to its `where` (defense in depth).

### 3.5 Live values and OPC UA

`NodeValuesGateway` (`/api/datasource-nodes/ws`):

- `WatchNodeValuesDto` gains `@IsUUID() projectId: string` (required). Missing/invalid → existing `BAD_REQUEST` error message.
- Before resolving the config: `canView(user, projectId)` — same rule as `TagValuesGateway.canView` (ADMIN, or any membership; inject `PrismaService`). Failure → `{ type: 'error', id, code: 'FORBIDDEN', message: 'Insufficient project permission' }`, watch not started, socket stays open (same as tag gateway). Not logged (client error).
- Config via `datasources.opcUaConfig(projectId, datasourceId)`; foreign/unknown id → `{ code: 'NOT_FOUND', message: 'Datasource not found' }` via existing `errorMessage`.
- `Watch` stores `projectId`; a watch is replaced when `projectId` or `datasourceId` changes.
- `revalidate` (periodic) additionally re-checks `canView(user, watch.projectId)`; on loss it stops the watch and sends the `FORBIDDEN` error. The existing `designer.access` socket gate is unchanged.

`TagValuesGateway`, `ProjectTagValuesController`, `RuntimeTagValuesController`, `TagWriteService`, `TagValueCollector`: unchanged. They resolve connections only through tags of an authorized project, and the composite FK guarantees those connections belong to the same project.

`OpcUaClientService`: unchanged (pool keyed by connection identity incl. credentials; browse cache keyed by pool key + node). Deleting one project's connection disposes a session possibly shared with an identical connection of another project; the other project reconnects on its next call (`withSession` reopens). Recoverable, no data exposed.

### 3.6 Project delete

`ProjectsService.remove(id)`: before deleting, `rows = prisma.datasource.findMany({ where: { projectId: id }, select: { id: true, config: true } })`; then the existing delete (DB cascades connections → tags → bindings); then `datasources.releaseConnections(rows, id)`. `ProjectsModule` imports `DatasourcesModule` (no cycle: `DatasourcesModule` imports Auth/Hmi/Runtime only). Comment "Connections are global and survive" replaced.

### 3.7 Import / export

Project import always creates a new project, which owns no connections, so mapping to existing connections would necessarily cross projects. New contract:

- `DatasourceMappingDto`: `sourceId` (UUID, required); `createConnection?: boolean` (`@IsOptional() @IsBoolean()`); `targetId?: string | null` kept for a clear error.
- Commit rules for every package connection that has tags: a mapping entry is required (`400 IMPORT_MAPPING_REQUIRED`, unchanged); a non-null `targetId` → `400 IMPORT_MAPPING_INVALID` `Connection <id> does not exist in the imported project`; `createConnection: true` → inside the import transaction `tx.datasource.create({ data: { projectId, name, type, externalId, status: 'ACTIVE', config: {} } })` from the package metadata (packages never carry config/secrets) and its tags are mapped to the new id; otherwise (`targetId: null`) tags are skipped with the existing `DATASOURCE_UNMAPPED` warning. Package names that collide after `NFKC+trim+lower` get a ` (2)`, ` (3)`… suffix (max 200 chars).
- Preview: `targets` is removed; `datasources[].suggestedTargetId` is removed. The preview no longer queries `prisma.datasource` at all (no cross-project listing).
- Export: `hmi/release-package-data.ts` adds `projectId` to the `db.datasource.findMany` filter (defense in depth; output unchanged for valid data).

### 3.8 Designer agent, simulator

Verified by reading: `designer-agent` reads only `prisma.tag` with `projectId: screen.projectId` and has no datasource-listing tool; `opcua-simulator/` has no datasource references. No change.

## 4. Frontend (`designer-web`)

### 4.1 Service (`features/datasources/services/datasource.service.ts`)

All functions take `projectId` first and build `const base = (projectId: string) => \`/projects/${projectId}/datasources\``:

`listProjectDatasources(projectId, signal)`, `getDatasourceUsage(projectId, id, signal)`, `createDatasource(projectId, payload)`, `updateDatasource(projectId, id, payload)`, `deleteDatasource(projectId, id, force)`, `testDatasourceConnection(projectId, id, signal)`, `browseOpcUa(projectId, id, options, signal)`, `readOpcUaNodes(projectId, id, nodeIds, signal)`. `listDatasources` is deleted.

### 4.2 Query keys (`datasources.keys.ts`)

```ts
export const datasourceKeys = {
  all: ['datasources'] as const,
  project: (projectId: string) => [...datasourceKeys.all, 'project', projectId] as const,
  list: (projectId: string) => [...datasourceKeys.project(projectId), 'list'] as const,
  usage: (projectId: string, id: string) => [...datasourceKeys.project(projectId), 'usage', id] as const,
  statuses: (projectId: string) => [...datasourceKeys.project(projectId), 'statuses'] as const,
  statusesOf: (projectId: string, sortedIds: readonly string[]) => [...datasourceKeys.statuses(projectId), ...sortedIds] as const,
  browseAll: (projectId: string, id: string) => [...datasourceKeys.project(projectId), 'browse', id] as const,
  browse: (projectId: string, id: string, nodeId: string) => [...datasourceKeys.browseAll(projectId, id), nodeId] as const,
  nodeValues: (projectId: string, id: string, nodeKey: string) => [...datasourceKeys.project(projectId), 'node-values', id, nodeKey] as const,
}
```

Mutations invalidate `datasourceKeys.project(projectId)` only. `useDeleteDatasource` additionally invalidates `tagKeys.all`, `tagValueKeys.all`, `projectKeys.all`, `widgetKeys.all`, `screenKeys.all` as today (tag/widget keys are already project-scoped where it matters). `useTags.ts` invalidates `datasourceKeys.project(projectId)` instead of `datasourceKeys.all`.

### 4.3 Hooks

- `useProjectDatasources(projectId)` (key `list(projectId)`); `useDatasources` deleted.
- `useDatasourceUsage(projectId, id)`, `useDatasourceConnectionStatuses(projectId, ids)`, `runConnectionTest(projectId, id)`.
- `useCreateDatasource(projectId)`, `useUpdateDatasource(projectId)`, `useDeleteDatasource(projectId)`.
- `useOpcUaBrowser(projectId, datasourceId)`, `useOpcUaNodeValues(projectId, datasourceId, nodeIds)`.
- `useCanManageConnections(projectId)`: `const { data } = useProject(projectId); return data?.accessPermission === 'EDIT' || data?.accessPermission === 'ADMIN'`. `accessPermission` is computed by the server (ADMIN role/owner → ADMIN, OPERATOR → VIEW), matching `ProjectAccessGuard`. No reference to `connections.manage`.
- `node-values-socket.service.ts`: `watch(projectId, datasourceId, nodeIds, handlers)`; the `watch` message includes `projectId`; a `FORBIDDEN` error is surfaced through `handlers.onError` like other errors.

### 4.4 UI

- `ProjectCommunicationTab` passes `projectId` to all hooks and to `ConnectionFormDialog`, `DeleteConnectionDialog`, `OpcUaBrowserDialog` (which already receives `projectId`). Create/edit/delete buttons use `useCanManageConnections(projectId)`.
- Deleted: `pages/ConnectionsPage.tsx`, `features/datasources/components/ConnectionsTable.tsx`, `hooks/useConnectionList.ts`, the `projectCount` field/sort and `filterAndSortConnections` (only consumers were the global page), `PERMISSIONS.connectionsManage`, the `DashboardNav` "Kết nối" item (and its admin-section condition), and the `PermissionRoute` wrapper for `/connections`. `ROUTES.connections` stays only as a redirect: `{ path: ROUTES.connections, element: <Navigate to={ROUTES.projects} replace /> }` (same pattern as `projectDataSources`).
- `ImportProjectDialog` + `project-import.mapper.ts` + `project-import.types.ts`: per package connection a shadcn `Select` with two options, `create` (default, "Tạo kết nối mới trong project") and `unmapped` ("Không cấu hình"). Payload: `{ sourceId, createConnection: true }` or `{ sourceId, targetId: null }`. `ImportTargetDatasource`, `targets`, `suggestedTargetId` removed.
- `RuntimePage.tsx` and Preview: no datasource calls exist (verified by grep); runtime values flow through project tag sockets. No change beyond confirming with the final grep.
- i18n (`vi`, `en`, `zh`, identical key sets): `connections.form.description` → "Kết nối thuộc riêng project này; project khác không xem hoặc dùng được."; `connections.delete.description` → "Kết nối bị xóa khỏi project này cùng toàn bộ biến tạo từ nó và binding của widget đến các biến đó. Không thể hoàn tác."; `connections.delete.noUsage` → "Project chưa tạo biến từ kết nối này."; `connections.columns.projects` and `nav.connections` removed; add `projects.import.createConnection`. Types comments in `datasource.types.ts` updated; `Datasource` gains `projectId: string`, loses `projectCount`.
- All UI uses existing shadcn/ui primitives (`Select`, `Dialog`, `Button`) and Tailwind; no new components.

## 5. Validation summary (external inputs)

| Input | Rule | Failure |
|---|---|---|
| `:projectId`, `:id` route params | required UUID (`ParseUUIDPipe` + guard RFC-4122 check) | 400 |
| Create/update body | existing `CreateDatasourceDto` / `UpdateDatasourceDto` (name, externalId, type, config); no `projectId` | 400 (unknown field / validation) |
| `force` query | optional boolean (`ParseBoolPipe`) | 400 |
| WS watch `projectId` | required UUID | `BAD_REQUEST` error message |
| WS watch `datasourceId`, `nodeIds` | unchanged (UUID, ≤ 500 strings of 1–512 chars) | `BAD_REQUEST` |
| Import mapping `createConnection` | optional boolean | 400 |
| Import mapping `targetId` | optional UUID or null; any non-null value | 400 `IMPORT_MAPPING_INVALID` |
| Tag `datasourceId` | UUID, must belong to the tag's project | 400 `Datasource not found` |

## 6. Error handling

| Operation | Failure | Recoverable? | Caller receives | Logged |
|---|---|---|---|---|
| Any datasource route | not a member / insufficient permission | yes | 403 `Insufficient project permission` | no |
| Any id route | unknown or foreign id | yes | 404 `Datasource not found` | no |
| List/create as ADMIN | project missing | yes | 404 `Project not found` | no |
| Create/update | duplicate name/endpoint in project | yes | 409 existing messages | no |
| Delete | owning project RUNNING / published without force | yes | 409 existing codes | no |
| Test/browse/read | non-OPC UA type | yes | 400 existing messages | no |
| Browse/read | OPC UA server error | yes (retry) | 502 | existing behaviour |
| Tag create/update | foreign datasource (check or FK P2003) | yes | 400 `Datasource not found` | no |
| WS watch | no project access | yes | `FORBIDDEN` message, socket open | no |
| WS watch | foreign/unknown datasource | yes | `NOT_FOUND` message | no |
| Project delete | releasing a session/cache fails | yes (non-fatal) | 200 (delete committed) | `warn` |
| Import commit | invalid mapping | yes | 400 `IMPORT_MAPPING_INVALID` / `IMPORT_MAPPING_REQUIRED` | no |
| Migration 028 | assertion failure / no user for orphan rows | fatal for deploy, DB unchanged | `RAISE EXCEPTION` message | migration runner output |

## 7. Invariant ownership

| Invariant | Owner | Why |
|---|---|---|
| Every connection has exactly one project | DB (`NOT NULL` + FK) | cannot be bypassed by any code path |
| A tag uses only a connection of its own project | DB (composite FK) + `TagsService` (friendly 400) | DB is the backstop for races/imports; service gives the API error |
| A request only sees its route project's connections | `DatasourcesService` (`{ id, projectId }` filters) | ADMIN bypasses the guard, so the query must scope |
| Caller may act on the project | `ProjectAccessGuard` | existing, centralized |
| Per-project name/endpoint uniqueness | `DatasourcesService` | needs JSON/URL normalization (§2.2) |
| Live node values only for own project | `NodeValuesGateway` | WS is outside HTTP guards |
| Frontend cache isolation | `datasourceKeys` include `projectId` | UX only; never a security boundary |

## 8. Files to change

Database: `database/migrations/028_project_scoped_datasources.sql` (new), `database/seeds/001_demo_data.sql`, `database/docs/database-schema.md`, `database/docs/erd.md`, `database/README.md`.

Server: `prisma/schema.prisma`, `prisma/migrations/20261012000000_project_scoped_datasources/migration.sql` (new), `prisma/seed.ts`; `src/modules/datasources/{datasources.controller.ts, datasources.service.ts, datasources.module.ts, node-values.gateway.ts, dto/watch-node-values.dto.ts}`; `src/modules/projects/{projects.controller.ts, projects.service.ts, projects.module.ts}`; `src/modules/tags/tags.service.ts`; `src/modules/release-packages/{project-import.service.ts, dto/project-import.dto.ts}`; `src/modules/hmi/release-package-data.ts`; specs listed in §9; `test/hmi.e2e-spec.ts`, `test/releases.e2e-spec.ts` (fixtures add `projectId`; import test uses `createConnection`).

Web: `src/features/datasources/{datasources.keys.ts, services/datasource.service.ts, services/node-values-socket.service.ts, hooks/*.ts, components/{ConnectionFormDialog,DeleteConnectionDialog,OpcUaBrowserDialog}.tsx, types/datasource.types.ts, utils/connection.utils.ts, index files}`; delete `components/ConnectionsTable.tsx`, `hooks/useConnectionList.ts`, `src/pages/ConnectionsPage.tsx`; `src/features/designer/components/sidebar/ProjectCommunicationTab.tsx`; `src/features/tags/hooks/useTags.ts`; `src/app/router.tsx`; `src/layouts/dashboard/DashboardNav.tsx`; `src/features/auth/constants/permission.constants.ts`; `src/features/projects/{components/import/ImportProjectDialog.tsx, utils/project-import.mapper.ts, types/project-import.types.ts}`; `src/i18n/locales/{vi,en,zh}.ts`; affected tests.

## 9. Test strategy

Backend unit (Jest, mocked Prisma — `pnpm test`):

- `datasources.service.spec.ts`: `findAll` queries `where: { projectId }`; `findOne/update/remove/usage/testConnection/browse/readNodes` with an id of project B called for project A → `NotFoundException('Datasource not found')` and no update/delete/OPC UA call; uniqueness query filtered by `projectId` (same name in another project allowed, same name/endpoint in same project → 409); `create` writes route `projectId`; `releaseConnections` swallows and logs errors.
- `datasources.controller` metadata spec (new, reflect `PROJECT_ACCESS_KEY`): every handler has `@ProjectAccess` with the table's permission and `resource: 'project'`; no handler has `connections.manage`.
- `project-access.guard.spec.ts`: `projects/:projectId/datasources/:id` resolves to `params.projectId` even when `body.projectId` differs.
- `tags.service.spec.ts` (new/extended): create/bulk/update with a foreign `datasourceId` → 400 and no write; P2003 → 400.
- `node-values.gateway.spec.ts`: watch without membership → `FORBIDDEN`; foreign datasource → `NOT_FOUND`; own project + own datasource → values; revalidate after membership removal stops the watch; missing `projectId` → `BAD_REQUEST`.
- `project-import` spec: preview has no `targets`; `targetId` non-null → `IMPORT_MAPPING_INVALID`; `createConnection` creates a connection with the new `projectId`; colliding names get suffixes.
- `projects.service` spec: `remove` releases connections of the deleted project only.

Backend e2e (Supertest, real local test DB via `pnpm test:e2e`; new `test/datasources.e2e-spec.ts`): users `memberA` (EDIT on A), `viewerA` (VIEW on A), `memberB`, ADMIN; connections `dsA`, `dsB`. Asserts AC7–13 and AC16: list of A excludes `dsB`; every `projects/A/datasources/dsB*` route → 404 for `memberA` and ADMIN; `memberB` on `projects/A/…` → 403; `viewerA` create/update/delete → 403; `/api/datasources` → 404; "OPC 1" in A and B → 201/201, second in A → 409; `POST /api/tags` in A with `dsB` → 400; `projects/A/tags/page?datasourceId=dsB` → empty; deleting project A removes `dsA` and its tags/bindings while `dsB` remains. Existing `hmi`/`releases` e2e suites updated and run.

Migration (throwaway DB only, never a shared environment): create a scratch database on the local docker Postgres, apply migrations 001–027, load a fixture (projects P1 older than P2 and P3; connection C with tags in P1 and P2 and bindings in both; connection U with no tags; connection with tags in P3 only), apply 028, then assert: C owned by P1, a copy owned by P2 with identical name/type/config/external_id, P2 tags point to the copy, tag/binding counts unchanged, U owned by P1, no NULL `project_id`, no deleted rows; apply 028 a second time → `NOTICE 028 already applied` and identical state. Repeat on an empty database, and on a database with connections but no projects (placeholder project created). Also run the Prisma drift check from §2.5. The fixture/assert SQL lives only in the implementer's scratch session; results are reported, not committed as executed claims.

Frontend (Vitest — `npm test`, `npm run validate`):

- `datasource.service` test: every function hits `/projects/<id>/datasources…`; grep check that no `'/datasources` literal without the project prefix remains.
- `useDatasourceMutations.test.tsx` / new hook test: data for project A and B cached under different keys; switching `projectId` never returns A's list for B; a mutation in A does not invalidate B's keys.
- `useCanManageConnections` test: EDIT/ADMIN → true, VIEW → false, independent of user permissions.
- `node-values-socket.service.test.ts`: watch message carries `projectId`.
- `project-import.mapper.test.ts`: default `create` → `createConnection: true`; `unmapped` → `targetId: null`.
- Router test or assertion: `/connections` redirects to `/projects`; i18n validation keeps key sets equal.

## 10. Edge cases

- Same OPC UA endpoint configured in two projects: allowed (two rows); OPC UA session may be shared internally (§3.5).
- Project with legacy duplicate-name connections after migration: listed normally; renaming either one passes the uniqueness check only once the names differ (pre-existing behaviour).
- ADMIN viewing project B's designer: sees only B's connections (route-scoped), never a global list.
- Open browser tab after deploy still calling `/api/datasources`: gets 404 and shows the existing error state until reload.
- Release built before migration referencing the original datasource id in `package_data` of P2: export metadata names it; runtime unaffected (tags resolve live).
- Deleting a connection while a node-values watch is open on it: the watch keeps its last config until the client changes it (pre-existing behaviour, same project only).

## 11. Backlog

- Atomic per-project uniqueness (advisory lock or `name_key` unique index) — pre-existing race, not required for isolation.
- Admin tool to move or copy a connection between projects — explicitly out of scope.
- Hard removal of the `connections.manage` permission row — kept now to stay non-destructive.
