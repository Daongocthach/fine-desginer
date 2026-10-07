# Design — Project-scoped communication connections (Datasource)

Source requirements: `requirements.md` (same folder). Revision 2: addresses `design-review.md` (1 HIGH, 1 MEDIUM, 6 NIT); responses are in §12.

## 1. Overview

Every `Datasource` row (OPC UA, simulator, Modbus…) gets a mandatory owner `project_id`. Ownership is enforced at three layers:

1. Database: `datasources.project_id NOT NULL` + FK to `projects` (`ON DELETE CASCADE`), and the existing `tags → datasources` FK is replaced by a composite FK `tags(project_id, datasource_id) → datasources(project_id, id)`. A tag can therefore never point at a connection of another project, whatever the application does.
2. Backend: all connection endpoints move under `projects/:projectId/datasources`, guarded by the existing global `ProjectAccessGuard` + `@ProjectAccess(…, 'project')`, and every service query filters by `{ id, projectId }`. A connection outside the route project returns `404 Datasource not found` (also for system ADMIN).
3. Frontend: every API wrapper, hook, query key and the node-values socket take `projectId`; the global `/connections` page, nav item and `listDatasources` disappear. Management lives only in the designer's Communication tab.

Existing shared connections are migrated by migration `028_project_scoped_datasources` (raw SQL set + identical Prisma runtime migration): the original row stays with the earliest-created project that has tags on it, each other using project gets a full copy with a new id and its tags are repointed, unused connections go to the earliest-created project. Mutable drafts of a copying project (widget config, screen documents, draft component versions, screen config) have the old id rewritten to the copy; immutable data (publication snapshots, `package_data`, published component versions, built release packages) keeps the old id, which a persisted per-project alias table `datasource_legacy_ids` resolves to the project's copy in the shared tag-list query. Nothing is deleted.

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

`datasource_legacy_ids` (new, filled only by migration 028; read-only for the application):

| Column / object | Definition |
|---|---|
| `project_id` | `UUID NOT NULL` — project that owns the copy |
| `legacy_id` | `UUID NOT NULL` — id of the original shared connection, still referenced by immutable data of `project_id` |
| `datasource_id` | `UUID NOT NULL` — the project's copy |
| `created_at` | `TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP` |
| `datasource_legacy_ids_pkey` | `PRIMARY KEY (project_id, legacy_id)` — one alias per project, so resolution is unambiguous |
| `datasource_legacy_ids_datasource_fkey` | `FOREIGN KEY (project_id, datasource_id) REFERENCES datasources(project_id, id) ON DELETE CASCADE ON UPDATE NO ACTION` — the alias can only point at a connection of the same project; deleting the copy or the project removes the alias |
| `idx_datasource_legacy_ids_datasource` | `INDEX (project_id, datasource_id)` — indexes the FK for cascades and the tag-list relation filter |

`legacy_id` deliberately has no FK: the original row belongs to another project and may be deleted later; the alias must still resolve the project's own old references.

Cascade paths after the change: `projects → datasources → tags → widget_bindings`, `projects → datasources → datasource_legacy_ids` and `projects → tags` (existing). Postgres accepts these paths.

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

0. Skip guard: if `datasources.project_id` exists with `is_nullable = 'NO'`, constraint `tags_project_id_datasource_id_fkey` exists and table `datasource_legacy_ids` exists → `RAISE NOTICE '028 already applied'; RETURN;`.
1. `ALTER TABLE datasources ADD COLUMN IF NOT EXISTS project_id UUID;`
2. Zero-project edge case: if any `datasources.project_id IS NULL` row exists and `projects` is empty:
   - owner := `SELECT id FROM users ORDER BY (role = 'ADMIN') DESC, created_at, id LIMIT 1`; if none → `RAISE EXCEPTION 'Migration 028: connections exist but no user can own a project for them. Create a user, then re-run.'` (whole block rolls back, nothing changed).
   - Insert a placeholder project `name = 'Kết nối đã chuyển đổi'`, `description = 'Tạo bởi migration 028 để giữ các kết nối dùng chung khi chưa có project nào.'`, `owner_id = owner` (code/status/sizes from column defaults).
   - Insert `project_members (project_id, user_id, permission) = (new, owner, 'ADMIN')`.
   - Insert `project_languages (project_id, locale, display_name, is_default)` (copied from `ProjectsService.create`): `('vi', 'Tiếng Việt', true)`, `('en', 'English', false)`, `('zh-TW', '繁體中文', false)`, `('zh-CN', '简体中文', false)`.
   - Insert `project_runtime_roles (project_id, code, name, can_write, sort_order)` (copied from `DEFAULT_RUNTIME_ROLES` in `runtime.constants.ts`, also used by migration 023): `('VIEWER', 'Viewer', false, 10)`, `('OPERATOR', 'Operator', true, 20)`, `('SUPERVISOR', 'Supervisor', true, 30)`. The implementer copies the exact column list (incl. `runtime_default_role_id` handling) from migration 023's backfill, not from memory.
   - No screen (screens are optional for a project).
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
6b. Rewrite connection ids inside the mutable drafts of each copying project (TAG_TABLE `config.tagDatasourceId`; ids are UUIDs, so a text replace of `old_id` is unambiguous). Only rows of `c.project_id` are touched, so the first project's references stay `old_id`:
   ```sql
   -- legacy widget rows (derived projection; trigger widgets_validate_code only re-checks code refs, which are unchanged)
   UPDATE widgets w SET config = jsonb_set(w.config, '{tagDatasourceId}', to_jsonb(c.new_id::text))
   FROM screens s, m028_copies c
   WHERE w.screen_id = s.id AND s.project_id = c.project_id
     AND w.config->>'tagDatasourceId' = c.old_id::text;
   -- screen config (walked by import remap the same way)
   UPDATE screens s SET config = replace(s.config::text, c.old_id::text, c.new_id::text)::jsonb
   FROM m028_copies c
   WHERE s.project_id = c.project_id AND s.config::text LIKE '%' || c.old_id::text || '%';
   -- draft screen documents (revision is not changed; a stale open tab that saves old_id is still resolved by the alias, step 10)
   UPDATE screen_documents d SET document = replace(d.document::text, c.old_id::text, c.new_id::text)::jsonb
   FROM screens s, m028_copies c
   WHERE d.screen_id = s.id AND s.project_id = c.project_id
     AND d.document::text LIKE '%' || c.old_id::text || '%';
   ```
   Not rewritten (resolved by the alias, step 10, see §2.4): `project_publications.snapshot` / `package_data`, built release packages, and all `component_versions`. PUBLISHED versions are blocked by `trg_component_versions_immutable`; DRAFT versions are skipped too because `component_versions.checksum` (= `checksum(source)` computed in TypeScript) would no longer match a SQL-rewritten source and is used by `ComponentLibraryService` as the draft's concurrency token. Since the component's next save writes whatever the editor sends, the alias keeps old ids working indefinitely.
7. Unused connections: `UPDATE datasources SET project_id = (SELECT id FROM projects ORDER BY created_at, id LIMIT 1) WHERE project_id IS NULL;`
8. Assertions (any failure → `RAISE EXCEPTION`, full rollback): no `datasources.project_id IS NULL`; no tag where `tags.project_id <> datasources.project_id`. (After step 10: row count of `datasource_legacy_ids` inserted this run = row count of `m028_copies`.)
9. Constraints/indexes, each guarded by a `pg_constraint` / `IF [NOT] EXISTS` check: `SET NOT NULL`; add `datasources_project_id_fkey`; `CREATE UNIQUE INDEX IF NOT EXISTS uq_datasources_project_id_id`; `CREATE INDEX IF NOT EXISTS idx_datasources_project_name`; `DROP INDEX IF EXISTS idx_datasources_name`; `ALTER TABLE tags DROP CONSTRAINT IF EXISTS tags_datasource_id_fkey`; add `tags_project_id_datasource_id_fkey`; `CREATE TABLE IF NOT EXISTS datasource_legacy_ids (…)` with the PK, FK and index of §2.1 (created after `uq_datasources_project_id_id`, which its FK references).
10. Aliases for the copies (the temp table `m028_copies` still exists; `ON COMMIT DROP`):
   ```sql
   INSERT INTO datasource_legacy_ids (project_id, legacy_id, datasource_id)
   SELECT project_id, old_id, new_id FROM m028_copies
   ON CONFLICT (project_id, legacy_id) DO NOTHING;
   ```
11. Retire the system permission without deleting it: `UPDATE permissions SET description = 'Không còn dùng: kết nối thuộc từng project và được quản lý theo quyền project (migration 028).', updated_at = CURRENT_TIMESTAMP WHERE code = 'connections.manage';` (row and `role_permissions` kept).

### 2.4 Migration decision and rationale

Decision: the recommended default, with "earliest-created project" (`projects.created_at`, tie-break `projects.id`) as the deterministic owner rule both for the original row of a shared connection and for connections without tags.

- Why keep the original row for one project instead of copying for all: existing ids stay valid for the project with the oldest history (release `package_data` and package exports reference datasource ids/names). Bindings of other projects reference tag ids and follow the copy through `tags.datasource_id`; their TAG_TABLE connection filters are handled as described below.
- Why "earliest-created" rather than "most tags": it depends on immutable data only, so the result does not change if the migration is evaluated at a different moment, and it is trivially explainable to an operator.
- Why unused connections go to the earliest project rather than being copied into every project: copying N unused connections into M projects multiplies clutter and every project would still "see" connections it never chose. One owner keeps them recoverable (an admin can recreate them elsewhere) with no data loss.
- Zero-project edge case: a placeholder project keeps the rows reachable through the normal UI without modelling an extra table (an archive table would either drift from `schema.prisma` or be dropped by the next `prisma migrate dev`). If not even a user exists, the migration aborts with a clear message and changes nothing.

References to connection ids outside `tags` (TAG_TABLE `config.tagDatasourceId`): two mechanisms, chosen per kind of data.

- Mutable drafts (widgets, screens, screen documents) are rewritten to the copy (step 6b), so new edits and new publishes carry the project's own id.
- Immutable data keeps `old_id` and is resolved through `datasource_legacy_ids` (step 10, §3.4). Rewriting it was rejected (review option (a)): the release builder writes `project/documents.json`, `components.json`, `tags.json`, `datasources.json` from `snapshot`/`package_data` into the package and `artifactChecksum` is the sha256 of the manifest of those files, so a rewrite would make the DB disagree with the stored artifact; published component versions are blocked by a trigger by design. The alias keeps publications, artifacts and component history byte-identical.
- The alias cannot leak: it is keyed by `project_id`, its FK forces `datasource_id` into the same project, and the tag query it feeds is still filtered by the viewer's `projectId`. For the first project `old_id` is its real connection; for P2 the alias maps `old_id` to P2's copy.

Non-destructive: the migration contains no `DELETE`/`TRUNCATE`; it only adds a column and a table, inserts rows (copies, aliases, placeholder project), updates `tags.datasource_id` and draft JSON (`old_id` → `new_id`) within the same project, replaces one FK with a stricter one, and drops one redundant index. Row counts of `tags`, `widgets`, `screen_documents`, `component_versions`, `project_publications` and `widget_bindings` are unchanged; `datasources` grows by the number of copies (+0 rows deleted).

Idempotent-safe:

- Atomic: one `DO` block, so a failure leaves the database exactly as before; there are no partial states to re-run from.
- Re-run after success: step 0 returns immediately. Even without step 0, every data step is restricted to `project_id IS NULL` rows (none exist after success), so `m028_usage`/`m028_copies` are empty and steps 4–6b and 10 touch nothing; the alias insert additionally uses `ON CONFLICT DO NOTHING`; every DDL step is guarded. A second run is a no-op.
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
  legacyIds  DatasourceLegacyId[]
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt  DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  @@unique([projectId, id], map: "uq_datasources_project_id_id")
  @@index([projectId, name, id], map: "idx_datasources_project_name")
  @@index([externalId], map: "idx_datasources_external_id")
  @@map("datasources")
}
```

```prisma
/// Former id of a shared connection, still referenced by immutable data
/// (release snapshots, published components) of `projectId`; resolves to the
/// project's own copy. Written only by migration 028.
model DatasourceLegacyId {
  projectId    String     @map("project_id") @db.Uuid
  legacyId     String     @map("legacy_id") @db.Uuid
  datasourceId String     @map("datasource_id") @db.Uuid
  datasource   Datasource @relation(fields: [projectId, datasourceId], references: [projectId, id], onDelete: Cascade, onUpdate: NoAction, map: "datasource_legacy_ids_datasource_fkey")
  createdAt    DateTime   @default(now()) @map("created_at") @db.Timestamptz(6)

  @@id([projectId, legacyId], map: "datasource_legacy_ids_pkey")
  @@index([projectId, datasourceId], map: "idx_datasource_legacy_ids_datasource")
  @@map("datasource_legacy_ids")
}
```

`Project`: add `datasources Datasource[]`.  
`Tag.datasource`: `@relation(fields: [projectId, datasourceId], references: [projectId, id], onDelete: Cascade, onUpdate: NoAction, map: "tags_project_id_datasource_id_fkey")`. `Tag.project` keeps `fields: [projectId]`.

Consistency check (mandatory in implementation, on a throwaway local DB only): `pnpm prisma:generate`, then `pnpm prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url <throwaway>` must print no difference. Prisma Client is never hand-edited.

### 2.6 Seeds and docs

- `designer-server/prisma/seed.ts`: the demo datasource upsert sets `projectId: project.id`; comment updated.
- `database/seeds/001_demo_data.sql`: `INSERT INTO datasources (id, project_id, …) VALUES (…, v_project_id, …)` (the project is inserted before, `v_project_id` already set); comment "global connection" updated. Seeds are not run.
- `database/docs/database-schema.md` §2.4 rewritten ("Kết nối theo project"): column, FK, cascade, composite FK from tags, per-project application-level uniqueness, indexes list (§ indexes: replace `idx_datasources_name` with `idx_datasources_project_name`, add `uq_datasources_project_id_id`); `tags.datasource_id` row notes the composite FK; new subsection for `datasource_legacy_ids` (purpose, PK, FK, written only by 028).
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

`@Permissions('connections.manage')` is removed everywhere. `ParseUUIDPipe` validates both params for every caller (400 on malformed ids); the guard's RFC-4122 check (400 `Invalid UUID`) additionally applies to non-admins only, because `ProjectAccessGuard.canActivate` returns early for ADMIN. Swagger: `@ApiTags('Datasources')`, summaries updated to "project connection".

### 3.2 Not-found vs forbidden convention

- Not a member of `:projectId` (or VIEW member on an EDIT route) → `403 Insufficient project permission` (guard; unchanged convention).
- Member of `:projectId` (or ADMIN), datasource id unknown or owned by another project → `404 Datasource not found` (`NotFoundException('Datasource not found')`, existing message). Never 403, so existence in another project is not revealed.
- ADMIN with a non-existent `:projectId`: `findAll` and `create` call `assertProject(projectId)` → `404 Project not found` (same as `DatabaseConnectionsService.assertProject`); id-based routes simply return `404 Datasource not found`.

### 3.3 `DatasourcesService`

All lookups use a private `findOwned(projectId, id, select)` = `prisma.datasource.findFirst({ where: { id, projectId }, select })`, throwing `NotFoundException('Datasource not found')`. `findUniqueOrThrow` is no longer used.

- `findAll(projectId)`: `assertProject`; `findMany({ where: { projectId }, include: { _count: { select: { tags: true } } }, orderBy: [{ name: 'asc' }, { id: 'asc' }] })` → `toResponse` (redacted config). `projectCount` is dropped from the response. Response gains `projectId`; `_count.tags` keeps its meaning for the Communication tab (this project's tags = all tags now).
- `create(projectId, dto)`: `assertProject`; `assertConnectionUnique(projectId, name, config)`; `create({ data: { projectId, … } })`. `CreateDatasourceDto` does not declare `projectId`, so a client-supplied `projectId` is rejected by the global `ValidationPipe` (`forbidNonWhitelisted`) with 400; ownership can only come from the route. This intentionally supersedes FR-3.4's "ignores": rejecting is stricter, gives the client a clear signal and matches the global pipe; nothing is created. Asserted in e2e (§9).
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

`projects/tag-list-query.ts` `tagListWhere(projectId, q, datasourceId)` — the single filter shared by the designer tag page (`ProjectsService.tagPage`), the runtime tag-list page and the runtime tag whitelist (`RuntimeAccessService`) — resolves legacy aliases. The `datasourceId` condition changes from `where.datasourceId = datasourceId` to:

```ts
if (datasourceId)
  where.datasource = {
    OR: [{ id: datasourceId }, { legacyIds: { some: { legacyId: datasourceId } } }],
  };
```

The function stays synchronous (no extra query, no change to callers). `where.projectId` is unchanged, so the result is still only the viewer project's tags: a foreign id that is neither the project's connection nor one of its aliases yields an empty result. Because aliases have `project_id` in their PK and FK, `legacyIds.some` on a tag's datasource can only match aliases of the tag's own project. The `q` search keeps its own `where.OR` (no key collision: the new condition is on `where.datasource`). Query cost: the relation filter becomes a semi-join on `datasources` (≤ a few rows per project, `uq_datasources_project_id_id` + `idx_datasource_legacy_ids_datasource`); `idx_tags_project_datasource_name` still serves `project_id` + order.

`hmi/tag-search.service.ts`: no change (no datasource filter). `runtime/runtime-access.service.ts` and `runtime/widget-access.ts`: no code change; they get alias resolution through `tagListWhere`. `ProjectsService.tagSummary`: the datasource-name lookup adds `projectId: id` to its `where` (defense in depth).

### 3.5 Live values and OPC UA

`NodeValuesGateway` (`/api/datasource-nodes/ws`):

- `WatchNodeValuesDto` gains `@IsUUID() projectId: string` (required). Missing/invalid → existing `BAD_REQUEST` error message.
- Order on every `watch` message (not only when a new `Watch` is created):
  1. Validate the DTO (missing/invalid → `BAD_REQUEST`).
  2. `canView(user, dto.projectId)` — same rule as `TagValuesGateway.canView` (ADMIN, or any membership; inject `PrismaService`). Failure → `{ type: 'error', id, code: 'FORBIDDEN', message: 'Insufficient project permission' }`; an existing watch for this subscription id is stopped; socket stays open (same as tag gateway). Not logged (client error).
  3. If an existing watch has a different `projectId` or `datasourceId`, stop it (it becomes "no watch").
  4. If there is no watch: resolve the config with `datasources.opcUaConfig(dto.projectId, dto.datasourceId)` and create the `Watch` (storing `projectId`); foreign/unknown id → `{ code: 'NOT_FOUND', message: 'Datasource not found' }` via existing `errorMessage`. Otherwise update the node ids of the existing watch as today.
- `revalidate` (periodic) additionally re-checks `canView(user, watch.projectId)`; on loss it stops the watch and sends the `FORBIDDEN` error. The existing `designer.access` socket gate is unchanged.

`TagValuesGateway`, `ProjectTagValuesController`, `RuntimeTagValuesController`, `TagWriteService`, `TagValueCollector`: unchanged. They resolve connections only through tags of an authorized project, and the composite FK guarantees those connections belong to the same project.

`OpcUaClientService`: unchanged (pool keyed by connection identity incl. credentials; browse cache keyed by pool key + node). Deleting one project's connection disposes a session possibly shared with an identical connection of another project; the other project reconnects on its next call (`withSession` reopens). Recoverable, no data exposed.

### 3.6 Project delete

`ProjectsService.remove(id)`: before deleting, `rows = prisma.datasource.findMany({ where: { projectId: id }, select: { id: true, config: true } })`; then the existing delete (DB cascades connections → tags → bindings); then `datasources.releaseConnections(rows, id)`. `ProjectsModule` imports `DatasourcesModule` (no cycle: `DatasourcesModule` imports Auth/Hmi/Runtime only). Comment "Connections are global and survive" replaced.

### 3.7 Import / export

Project import always creates a new project, which owns no connections, so mapping to existing connections would necessarily cross projects. New contract:

- `DatasourceMappingDto`: `sourceId` (UUID, required); `createConnection?: boolean` (`@IsOptional() @IsBoolean()`); `targetId?: string | null` kept for a clear error.
- Commit (`ProjectImportService.commit`), for every package connection that has tags. A mapping entry is required (`400 IMPORT_MAPPING_REQUIRED`, unchanged). Precedence per entry:
  1. `targetId` non-null → `400 IMPORT_MAPPING_INVALID` `Connection <id> does not exist in the imported project`, regardless of `createConnection`.
  2. Else `createConnection === true` → create.
  3. Else → unmapped (tags skipped with the existing `DATASOURCE_UNMAPPED` warning).
  The global `prisma.datasource.findMany` / `targetIds` set is removed.
- Ordering (the remap runs before the transaction and needs the target ids):
  1. Before `remapProjectPackage`, for each "create" entry pre-generate `const newId = randomUUID()` and `mapping.set(sourceId, newId)`; collect `created: { id: newId, name, type, externalId }[]` from the package metadata (packages never carry config/secrets). Names that collide after `NFKC + trim + lowercase` (same normalization as `assertConnectionUnique`) get a ` (2)`, ` (3)`… suffix, truncated to 200 chars before the suffix.
  2. `remapProjectPackage(data, { datasources: mapping, urls, presetIds })` (unchanged signature). Tags of mapped connections get `datasourceId = newId` (existing code).
  3. Inside the existing `$transaction`, after `tx.project.create` and before `tx.tag.createMany`: `if (created.length) await tx.datasource.createMany({ data: created.map((d) => ({ ...d, projectId, status: 'ACTIVE', config: {} })) })`. The composite FK requires this order. Any failure rolls back project, connections and tags together (existing transaction).
- `tagDatasourceId` in screens: `remapProjectPackage`'s `walk(value, key)` gets one key rule, applied before the generic string rewrite: when `key === 'tagDatasourceId'` and the value is a non-empty string, return `datasourceTargets.get(value.toLowerCase()) ?? ''`, where `datasourceTargets` is built once at the top of `remapProjectPackage` as `new Map([...options.datasources].map(([source, target]) => [source.toLowerCase(), target]))` (commit's mapping keys keep the package's casing, which the existing tag loop relies on). A mapped (created) connection becomes its new id; an unmapped connection, or an id that is not a package connection at all (e.g. a stale reference), becomes `''` (= "all connections", which `tagListScope` already treats as no filter). Connection ids are not registered in `ids`/`kinds`, so the generic exact-UUID rewrite and the custom-code scan are unaffected. `walk` already covers documents, `screen.config`, component version sources and tag config.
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
- `useCanManageConnections(projectId)`: `const role = useAuthStore((s) => s.user?.role); const { data } = useProject(projectId); if (role === ROLES.operator) return false; return data?.accessPermission === 'EDIT' || data?.accessPermission === 'ADMIN'`. The OPERATOR check mirrors `ProjectAccessGuard.effectivePermission` (OPERATOR → VIEW), because `ProjectsService.accessPermission` returns `ADMIN` for an owner before any role downgrade. UX only; the server is the boundary. No reference to `connections.manage`.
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
| Import mapping `targetId` | optional UUID or null; any non-null value (checked before `createConnection`) | 400 `IMPORT_MAPPING_INVALID` |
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
| A legacy alias resolves only to a connection of its own project | DB (PK `(project_id, legacy_id)` + composite FK) + `tagListWhere` (tag `projectId` filter) | alias rows are migration data; the query can never cross projects |
| Immutable release data is never rewritten | migration 028 (does not touch publications/component versions) + existing trigger | artifacts carry checksums; history must stay byte-identical |
| Live node values only for own project | `NodeValuesGateway` | WS is outside HTTP guards |
| Frontend cache isolation | `datasourceKeys` include `projectId` | UX only; never a security boundary |

## 8. Files to change

Database: `database/migrations/028_project_scoped_datasources.sql` (new), `database/seeds/001_demo_data.sql`, `database/docs/database-schema.md`, `database/docs/erd.md`, `database/README.md`.

Server: `prisma/schema.prisma`, `prisma/migrations/20261012000000_project_scoped_datasources/migration.sql` (new), `prisma/seed.ts`; `src/modules/datasources/{datasources.controller.ts, datasources.service.ts, datasources.module.ts, node-values.gateway.ts, dto/watch-node-values.dto.ts}`; `src/modules/projects/{projects.controller.ts, projects.service.ts, projects.module.ts}`; `src/modules/tags/tags.service.ts`; `src/modules/projects/tag-list-query.ts` (alias resolution); `src/modules/release-packages/{project-import.service.ts, project-import-remap.ts, dto/project-import.dto.ts}`; `src/modules/hmi/release-package-data.ts`; specs listed in §9; `test/hmi.e2e-spec.ts`, `test/releases.e2e-spec.ts` (fixtures add `projectId`; import test uses `createConnection`).

Web: `src/features/datasources/{datasources.keys.ts, services/datasource.service.ts, services/node-values-socket.service.ts, hooks/*.ts, components/{ConnectionFormDialog,DeleteConnectionDialog,OpcUaBrowserDialog}.tsx, types/datasource.types.ts, utils/connection.utils.ts, index files}`; delete `components/ConnectionsTable.tsx`, `hooks/useConnectionList.ts`, `src/pages/ConnectionsPage.tsx`; `src/features/designer/components/sidebar/ProjectCommunicationTab.tsx`; `src/features/tags/hooks/useTags.ts`; `src/app/router.tsx`; `src/layouts/dashboard/DashboardNav.tsx`; `src/features/auth/constants/permission.constants.ts`; `src/features/projects/{components/import/ImportProjectDialog.tsx, utils/project-import.mapper.ts, types/project-import.types.ts}`; `src/i18n/locales/{vi,en,zh}.ts`; affected tests.

## 9. Test strategy

Backend unit (Jest, mocked Prisma — `pnpm test`):

- `datasources.service.spec.ts`: `findAll` queries `where: { projectId }`; `findOne/update/remove/usage/testConnection/browse/readNodes` with an id of project B called for project A → `NotFoundException('Datasource not found')` and no update/delete/OPC UA call; uniqueness query filtered by `projectId` (same name in another project allowed, same name/endpoint in same project → 409); `create` writes route `projectId`; `releaseConnections` swallows and logs errors.
- `datasources.controller` metadata spec (new, reflect `PROJECT_ACCESS_KEY`): every handler has `@ProjectAccess` with the table's permission and `resource: 'project'`; no handler has `connections.manage`.
- `project-access.guard.spec.ts`: `projects/:projectId/datasources/:id` resolves to `params.projectId` even when `body.projectId` differs.
- `tags.service.spec.ts` (new/extended): create/bulk/update with a foreign `datasourceId` → 400 and no write; P2003 → 400.
- `node-values.gateway.spec.ts`: watch without membership → `FORBIDDEN`; foreign datasource → `NOT_FOUND`; own project + own datasource → values; revalidate after membership removal stops the watch; missing `projectId` → `BAD_REQUEST`.
- `project-import` spec: preview has no `targets` and does not call `prisma.datasource.findMany`; `targetId` non-null → `IMPORT_MAPPING_INVALID` even with `createConnection: true`; `createConnection` → `tx.datasource.createMany` called with the pre-generated id and the new `projectId` before `tx.tag.createMany` (call order asserted), tags carry that id; a failing `tx.tag.createMany` rejects the whole transaction (mocked `$transaction` propagates, no files left); colliding names get suffixes.
- `project-import-remap.spec.ts`: a TAG_TABLE document node, a `screen.config` and a component version source with `tagDatasourceId = DS` (mapped to `id(900)`) end up with `id(900)`; with `DS2` (mapped `null`) and with an id that is not a package connection they end up `''`; mixed-case source ids resolve; other UUID strings are unchanged.
- `tag-list-query.spec.ts` (new): with `datasourceId`, the where is `{ projectId, datasource: { OR: [{ id }, { legacyIds: { some: { legacyId: id } } }] } }`; combined with `q` both `OR`s are present.
- `runtime-access.service.spec.ts`: a snapshot TAG_TABLE scope with `tagDatasourceId = old_id` passes the alias-aware where to `tag.findMany` for `tagListPage` and the whitelist (the existing spec builds scopes from `table('list', { tagDatasourceId: DS })`; extend its expectation).
- `projects.service` spec: `remove` releases connections of the deleted project only.

Backend e2e (Supertest, real local test DB via `pnpm test:e2e`; new `test/datasources.e2e-spec.ts`): users `memberA` (EDIT on A), `viewerA` (VIEW on A), `memberB`, ADMIN; connections `dsA`, `dsB`. Asserts AC7–13 and AC16: list of A excludes `dsB`; every `projects/A/datasources/dsB*` route → 404 for `memberA` and ADMIN; `memberB` on `projects/A/…` → 403; `viewerA` create/update/delete → 403; `/api/datasources` → 404; "OPC 1" in A and B → 201/201, second in A → 409; `POST /api/tags` in A with `dsB` → 400; `projects/A/tags/page?datasourceId=dsB` → empty; `POST projects/A/datasources` with body `{ …valid, projectId: B }` → 400 and the list of A and B is unchanged; an alias row `(A, legacy, dsA)` inserted by the fixture makes `projects/A/tags/page?datasourceId=legacy` return A's tags while `projects/B/tags/page?datasourceId=legacy` returns none; deleting project A removes `dsA` and its tags/bindings while `dsB` remains. Existing `hmi`/`releases` e2e suites updated and run.

Migration (throwaway DB only, never a shared environment): create a scratch database on the local docker Postgres, apply migrations 001–027, load a fixture (projects P1 older than P2 and P3; connection C with tags in P1 and P2 and bindings in both; connection U with no tags; connection with tags in P3 only), apply 028, then assert: C owned by P1, a copy owned by P2 with identical name/type/config/external_id, P2 tags point to the copy, tag/binding counts unchanged, U owned by P1; TAG_TABLE references: P1 and P2 each have a widget row, a screen document node, a PUBLISHED and a DRAFT component version and a publication snapshot with `tagDatasourceId = C` — after 028 P2's widget row and document say the copy id, P2's component versions and snapshot are byte-identical (and P2's `package_data`), `datasource_legacy_ids` has exactly `(P2, C, copy)`, and every P1 reference is unchanged; no NULL `project_id`, no deleted rows; apply 028 a second time → `NOTICE 028 already applied` and identical state. Repeat on an empty database, and on a database with connections but no projects (placeholder project created). Also run the Prisma drift check from §2.5. The fixture/assert SQL lives only in the implementer's scratch session; results are reported, not committed as executed claims.

Frontend (Vitest — `npm test`, `npm run validate`):

- `datasource.service` test: every function hits `/projects/<id>/datasources…`; grep check that no `'/datasources` literal without the project prefix remains.
- `useDatasourceMutations.test.tsx` / new hook test: data for project A and B cached under different keys; switching `projectId` never returns A's list for B; a mutation in A does not invalidate B's keys.
- `useCanManageConnections` test: EDIT/ADMIN → true, VIEW → false, independent of user permissions; OPERATOR user who owns the project (`accessPermission: 'ADMIN'`) → false.
- `node-values-socket.service.test.ts`: watch message carries `projectId`.
- `project-import.mapper.test.ts`: default `create` → `createConnection: true`; `unmapped` → `targetId: null`.
- Router test or assertion: `/connections` redirects to `/projects`; i18n validation keeps key sets equal.

## 10. Edge cases

- Same OPC UA endpoint configured in two projects: allowed (two rows); OPC UA session may be shared internally (§3.5).
- Project with legacy duplicate-name connections after migration: listed normally; renaming either one passes the uniqueness check only once the names differ (pre-existing behaviour).
- ADMIN viewing project B's designer: sees only B's connections (route-scoped), never a global list.
- Open browser tab after deploy still calling `/api/datasources`: gets 404 and shows the existing error state until reload.
- Release of P2 built before the migration: `snapshot`, `package_data` and the built package keep `old_id` (accepted, review finding 8). Runtime tag tables resolve it through the alias. Exported metadata (`datasources.json`: id, name, type, externalId) names `old_id` with the same name/type/externalId as P2's copy; no config is exposed. Re-importing that package is self-consistent (its tags and documents both say `old_id`, mapped by the import like any package connection). Legacy releases with `package_data = null` collect live tags (copy id) while documents say `old_id`; on import those tag tables fall back to "all connections" (`''`) — no data leak, only a looser filter.
- TAG_TABLE inside a component version of P2 edited in the designer: the source still says `old_id`; the table shows the right tags (alias), but the connection `Select` of `TagTableEditor` (built from `tagSummary` groups, which use real ids) shows no selected item until the user picks a connection, which writes the copy id. Accepted: cosmetic, self-healing on next edit.
- Deleting P2's copy cascades its alias row; deleting the original C (P1) does not affect P2's alias (no FK on `legacy_id`).
- Deleting a connection while a node-values watch is open on it: the watch keeps its last config until the client changes it (pre-existing behaviour, same project only).

## 11. Backlog

- Atomic per-project uniqueness (advisory lock or `name_key` unique index) — pre-existing race, not required for isolation.
- Admin tool to move or copy a connection between projects — explicitly out of scope.
- Hard removal of the `connections.manage` permission row — kept now to stay non-destructive.
- Rewriting legacy ids inside draft component versions (needs app-level checksum recompute); the alias already covers every read path.

## 12. Responses to design review (revision 2)

1. HIGH, TAG_TABLE `tagDatasourceId` not rewritten: addressed. Step 6b rewrites mutable drafts of each copying project (`widgets.config`, `screens.config`, `screen_documents.document`). Immutable data takes option (b): new table `datasource_legacy_ids` (SQL §2.1/§2.3 steps 9–10, Prisma `DatasourceLegacyId` §2.5) resolved inside the shared `tagListWhere` (§3.4). The designer tag page, runtime tag-list page and runtime whitelist all get it with no caller change. Option (a) was rejected after checking `release-builder.service.ts`: the package embeds `snapshot`/`package_data`-derived files, and `artifactChecksum` covers them through the manifest. Draft component versions are also left to the alias, because their `checksum` is a TypeScript-computed concurrency token. §2.4, the §9 fixture and the unit/e2e tests are extended.
2. MEDIUM, import `createConnection`: addressed in §3.7. The changes are:
   - Ids are pre-generated before `remapProjectPackage`.
   - `tx.datasource.createMany` runs before `tx.tag.createMany` in the same transaction.
   - Precedence is explicit: `targetId` non-null → 400, else `createConnection` → create, else unmapped.
   - `walk()` has a `tagDatasourceId` key rule: mapped → new id; unmapped or unknown → `''`.
   - Specs are added in §9.
3. NIT, create body `projectId`: kept 400. §3.3 states that this supersedes FR-3.4, and an e2e assertion is added.
4. NIT, `canView` timing: §3.5 now gives the per-message order (DTO → `canView` → replace on project/datasource change → `opcUaConfig(projectId, datasourceId)`).
5. NIT, guard UUID check for ADMIN: reworded in §3.1.
6. NIT, OPERATOR owners: `useCanManageConnections` returns false for role OPERATOR. A test case is added.
7. NIT, placeholder language literals: inlined in §2.3 step 2, together with the runtime role literals.
8. NIT, stale `package_data` ids: accepted and documented in §10. They resolve at runtime through the alias, and no config is exposed.
