# Design review: Project-scoped communication connections (Datasource)

Reviewed: `design.md` against `requirements.md` and the current source (designer-server, designer-web, database).

Verdict: CHANGES_REQUESTED (1 HIGH, 1 MEDIUM, 6 NIT)

Most of the design holds up. The schema change is consistent between SQL 028 and Prisma (NOT NULL, FK with CASCADE, the `(project_id, id)` unique index as the target of a composite tag FK, the index swap). Route scoping, the 404/403 convention, tag validation, the WS project check, project delete and frontend key threading are concrete. There is a concrete e2e test proving project A's routes return 404 for `dsB`. The two blocking problems are both about datasource ids that live outside `tags.datasource_id`: the migration does not touch them, and import does not remap them.

## Findings

### 1. HIGH: Migration 028 leaves TAG_TABLE `tagDatasourceId` references pointing at the original row, so copied projects lose their tag tables (designer and runtime)

Where: §2.3 steps 5–6, §2.4 "Non-destructive", §9 migration fixture.

The design says that after repointing tags, "widget_bindings reference tag ids … need no update". That is true for bindings. It is not true for widget config. A TAG_TABLE in tag-list mode stores a connection id in `config.tagDatasourceId`:
- server: `runtime/widget-access.ts` `tagListScope()`
- web: `widgets/utils/tag-table.utils.ts`, `TagTableEditor.tsx`

Runtime builds its scopes from the publication snapshot (`runtime-access.service.ts` `allTagScopes(snapshot)`), then filters with `tagListWhere(viewer.projectId, q, scope.datasourceId)`. After 028, project P2's tags point to the copy `new_id`, but P2's widget configs, screen documents, component sources and published snapshots still say `old_id`. That id now belongs to P1. P2's tag tables then show zero rows in both the designer and the published runtime. This does not leak data (the query is still project-scoped), but it silently breaks existing screens. That conflicts with FR-2 ("no tag, binding or connection config is lost") and with AC2's intent.

Fix: add step 6b to the DO block, after step 6. For each `m028_copies` row, rewrite the id inside the copying project only. Ids are UUIDs, so a text replace is unambiguous.

```sql
-- widgets (legacy rows)
UPDATE widgets w SET config = jsonb_set(w.config, '{tagDatasourceId}', to_jsonb(c.new_id::text))
FROM screens s, m028_copies c
WHERE w.screen_id = s.id AND s.project_id = c.project_id
  AND w.config->>'tagDatasourceId' = c.old_id::text;
-- screen documents (mutable drafts)
UPDATE screen_documents d SET document = replace(d.document::text, c.old_id::text, c.new_id::text)::jsonb
FROM screens s, m028_copies c
WHERE d.screen_id = s.id AND s.project_id = c.project_id
  AND d.document::text LIKE '%' || c.old_id::text || '%';
-- component versions of the project (same pattern, joined through component_definitions.project_id)
-- project_publications.snapshot and package_data of the project (same pattern, WHERE project_id = c.project_id)
```

The implementer must confirm the real table and column names from `schema.prisma` (`ScreenDocumentRow`, `ComponentVersion`, `ProjectPublication`).

For publications, pick one approach and document it:

- (a) Rewrite `snapshot`/`package_data` as above. The design must also confirm that built release artifacts (`artifactChecksum`, the dist) do not embed the snapshot. If they do, a rewrite makes the artifact disagree with the DB, so choose (b).
- (b) Keep publications immutable and record the mapping in a persisted table, `datasource_legacy_ids(project_id, legacy_id, datasource_id)`, filled from `m028_copies`. `RuntimeAccessService` then resolves `scope.datasourceId` through it before calling `tagListWhere`.

Also:

- Add the rewrite to the §2.4 non-destructive statement.
- Add it to the §9 migration fixture: P2 has a TAG_TABLE widget, a document node and a publication snapshot with `tagDatasourceId = C`. After 028, all three resolve to P2's copy, and P1's references are unchanged.
- Add a backend unit test for whichever runtime path is chosen.

### 2. MEDIUM: Import with `createConnection` is not feasible as written, and it leaves `tagDatasourceId` unmapped

Where: §3.7.

Problem 1: ordering. In `project-import.service.ts` `commit()`, `remapProjectPackage(data, { datasources: mapping, … })` runs before `$transaction`, and it needs the target connection id at that point to rewrite `tag.datasourceId`. The design says the datasource is created "inside the import transaction … and its tags are mapped to the new id". It does not say how the id exists before remap runs.

Problem 2: references in screens. `remapProjectPackage` does not register datasource ids in its id map. `walk()` therefore leaves `tagDatasourceId` in documents, screen config and component sources at the source-system id. Imported tag tables then filter on a foreign or non-existent connection and show nothing.

Fix: specify the following.

1. In `commit()`, for every mapping with `createConnection: true`, pre-generate `const newId = randomUUID()` and put `mapping.set(sourceId, newId)` before calling `remapProjectPackage`.
2. Extend `RemapOptions` (or `presetIds`) so mapped datasource ids are registered with kind `'datasource'`. `walk()` then rewrites `tagDatasourceId` (and any other id-in-config) to the new id. For unmapped connections (`targetId: null`), clear the `tagDatasourceId` value to `''`, the same as "all connections".
3. Inside the transaction, call `tx.datasource.createMany({ data: [{ id: newId, projectId, name, type, externalId, status: 'ACTIVE', config: {} }] })` before `tx.tag.createMany`. The composite FK requires this order.
4. State the precedence explicitly:
   - `targetId` non-null → 400 `IMPORT_MAPPING_INVALID`, regardless of `createConnection`.
   - Else `createConnection === true` → create.
   - Else → unmapped.
5. Add to the §9 project-import spec: an imported TAG_TABLE document node whose `tagDatasourceId` equals the package connection ends up with the created connection's id. Tag creation and datasource creation happen in one transaction (a failure rolls both back).

### 3. NIT: The create-body `projectId` behaviour contradicts the requirement wording

Where: §3.3 `create`, §5.

FR-3.4 says create "ignores" a client-supplied `projectId`. The design rejects it with 400 via `forbidNonWhitelisted`. The design's choice is safer and matches the global pipe.

Fix: keep 400. Add a line in §3.3 that this intentionally supersedes FR-3.4's "ignore". Add an e2e assertion: `POST projects/A/datasources` with `{ projectId: B }` returns 400 and creates nothing.

### 4. NIT: When the node-values `canView` check runs is ambiguous

Where: §3.5. "Before resolving the config" can be read as "only when a new Watch is created". In `node-values.gateway.ts` `watch()`, the config is only resolved in the `!watch` branch.

Fix: state that the order on every `watch` message is: validate DTO → `canView(user, dto.projectId)` → if the existing watch has a different `projectId` or `datasourceId`, stop it → resolve config with `opcUaConfig(projectId, datasourceId)` when there is no watch.

### 5. NIT: The guard's UUID claim does not apply to ADMIN

Where: §3.1. "The guard also rejects non-RFC-4122 `:id`/`:projectId` with 400". `ProjectAccessGuard.canActivate` returns `true` for ADMIN before `resolveProjectId`, so for ADMIN only `ParseUUIDPipe` validates.

Fix: reword to say "`ParseUUIDPipe` validates both params for everyone; the guard's RFC-4122 check additionally applies to non-admins".

### 6. NIT: `useCanManageConnections` can disagree with the guard for project owners with role OPERATOR

Where: §4.3. `ProjectsService` `accessPermission` returns `ADMIN` when `user.id === project.ownerId`, before the OPERATOR downgrade. The guard downgrades OPERATOR to VIEW. The UI would show buttons that then get a 403. This is UX only, not a security issue.

Fix: in the hook, return `false` when the current user's role is `OPERATOR`. Otherwise `accessPermission === 'EDIT' || 'ADMIN'`. Add a test case for it.

### 7. NIT: Placeholder-project language values are not listed

Where: §2.3 step 2. "Same values as `ProjectsService.create`" leaves the implementer to copy literals into SQL.

Fix: list them inline, copied from `projects.service.ts` lines ~55–80:
- locales `vi` (default), `en`, `zh-TW`, `zh-CN`
- the matching `display_name` values

### 8. NIT: Old release `package_data` of copying projects still names the original datasource id

Where: §10. For P2 releases built before 028, export lists `{ id: old_id, name, type, externalId }` of a row now owned by P1. The name/type/externalId are identical to P2's copy and no config is exposed, so nothing leaks. It is still a stale reference.

Fix: if Finding 1 option (a) is chosen, the same rewrite covers `package_data`. Otherwise state it as accepted in §10.

## Verified assumptions

- `Datasource` has no `projectId`. Uniqueness is application-level only (`assertConnectionUnique`, global `findMany`).
- `DatasourcesController` is `@Controller('datasources')` with only `@Permissions` gates. Every lookup is `findUnique`/`findUniqueOrThrow` by id.
- `ProjectAccessGuard` with `resource === 'project'` returns `routeProjectId ?? routeId`. Body `projectId` is ignored when a route id exists. ADMIN bypasses membership.
- `ProjectAccessGuard.uuid()` regex requires the RFC-4122 version/variant nibbles, so `gen_random_uuid()` is the right choice.
- The existing tag FK is `tags_datasource_id_fkey`, both in Prisma init and from 001's inline REFERENCES (default name). `idx_datasources_name` exists in both migration sets.
- Prisma migration naming: the latest is `20261011000000_…`, so `20261012000000_…` sorts after it. 027 uses the "Runtime-equivalent migration" header plus `BEGIN`.
- `TagsService.validateDatasource` checks existence only. `handleCreateError` maps only P2002, so adding the P2003 mapping is a real change. `UpdateTagDto` allows `datasourceId`.
- `ProjectsService.remove` only deletes the project (no session/cache release). `ProjectsService.datasources` lists every connection. `tagSummary` looks up names without a project filter.
- No module cycle: `ProjectsModule` is imported only by `AppModule`. `DatasourcesModule` imports Auth/Hmi/Runtime and currently exports only `TagMetadataCache`.
- `NodeValuesGateway.watch` resolves config via `datasources.opcUaConfig(id)`. `errorMessage` maps 404 to `NOT_FOUND`. `TagValuesGateway.canView` has the stated rule.
- `project-import.service.ts` lists all datasources for preview and commit. Import always creates a new project (`randomUUID()` projectId).
- `release-package-data.ts` filters `db.datasource.findMany` by id only. The design adds `projectId`.
- `designer-agent` and `opcua-simulator/src` contain no datasource references. `RuntimePage.tsx` has no datasource calls.
- Web: `listDatasources`, `useDatasources`, `ConnectionsPage`, `ConnectionsTable`, `useConnectionList`, `projectCount`, `PERMISSIONS.connectionsManage`, the DashboardNav item and the `/connections` `PermissionRoute` exist as described. `OpcUaBrowserDialog` already receives `projectId`. `useProject` exists and `accessPermission` is server-computed.
- `database/seeds/001_demo_data.sql` inserts the project (`v_project_id`) before datasources.

## Unverified or wrong assumptions

- Wrong: "widget_bindings reference tag ids, which do not change, so bindings need no update" is used as if it covered all screen references. TAG_TABLE `config.tagDatasourceId` holds datasource ids in widgets, documents, components and publication snapshots (Finding 1).
- Wrong or incomplete: §3.7 implies a created import connection's id can be assigned inside the transaction. The remap needs it earlier, and `walk()` does not remap datasource ids (Finding 2).
- Unverified: Prisma 6 accepting `Tag.projectId` in two relations (`project`, plus the composite `datasource`) with `onDelete: Cascade`, and the exact DDL it would generate. The mandated `migrate diff` drift check is the right gate. It could not be run in this review.
- Unverified: whether release build artifacts embed the publication snapshot. This decides Finding 1 option (a) vs (b).
- Unverified: whether `prisma migrate deploy` wraps the script in a transaction. The design avoids depending on it with a single `DO` block, which is sound.
