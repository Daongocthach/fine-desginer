# Requirements — Project-scoped communication connections (Datasource)

## Summary

User request (vi): "tôi muốn connection truyền thông theo project opc ua project nào kết nối thì project khác ko xem được".

Today a communication connection (Prisma `Datasource`, table `datasources`: OPC UA, simulator…) is global. Migration 019 removed the old `gateway → project` ownership; every project lists all connections (`GET /api/datasources`, `GET /api/projects/:id/datasources`), and management is gated by the system permission `connections.manage` on a global `/connections` dashboard page. Tags are already project-owned (`tags.project_id`) but may reference any connection.

Goal: each connection belongs to exactly one project. A connection created in project A must not be visible, listable, readable, editable, deletable, testable, browsable or usable (tags, bindings, live values, runtime, import/export) from project B.

### Current state found during investigation

- `designer-server/prisma/schema.prisma` `model Datasource` has no `projectId`; uniqueness of name and endpoint is enforced system-wide in `DatasourcesService.assertConnectionUnique` (application level, no DB unique index).
- `DatasourcesController` (`/datasources`, `/datasources/:id/{usage,test-connection,browse,read}`) uses only system permissions (`connections.manage`, `designer.access`), not `ProjectAccessGuard`.
- `ProjectsController GET /projects/:id/datasources` returns every global connection with this project's tag count.
- `TagsService.validateDatasource` only checks that the datasource exists (400 `Datasource not found`), not its project.
- `DatasourcesService.usage/remove` aggregate across all projects (running/published guards per project).
- `NodeValuesGateway` (`/api/datasource-nodes/ws`) watches by `datasourceId` with only `designer.access`; no project check.
- `ProjectImportService` lists every datasource as an import mapping target (`prisma.datasource.findMany()` without filter).
- Release package export (`hmi/release-package-data.ts`) derives datasources from the project's tags.
- Web: `listDatasources` (`/datasources`), `useDatasources`, global `ConnectionsPage` + nav item behind `PERMISSIONS.connectionsManage`, `ProjectCommunicationTab` uses `useProjectDatasources` + `useCanManageConnections`; `datasourceKeys` has global keys (`list`, `usage(id)`, `browse(id)`, `nodeValues(id)`, `statuses`).
- Pattern reference: `ProjectDatabaseConnection` (migration 027, `projects/:projectId/database-connections`, `ProjectAccessGuard` + `@ProjectAccess`, `findFirst({ id, projectId })` → 404, `@@unique([projectId, nameKey])`).
- `opcua-simulator/` and `designer-agent` have no datasource references (verified by grep); expected unaffected.

## Functional Requirements

### FR-1 Database ownership
1. `datasources` gets a `project_id UUID NOT NULL` column, FK to `projects(id)` `ON DELETE CASCADE ON UPDATE NO ACTION`, with an index leading on `project_id`.
2. Delivered as a new migration `database/migrations/028_project_scoped_datasources.sql` (name finalized in design), wrapped in a transaction, following the style of 019/027.
3. `schema.prisma`: `Datasource.projectId` + `project` relation; `Project.datasources Datasource[]`; doc comment updated (no longer "global"). Prisma client regenerated via the package's normal script (`npx prisma generate` / existing npm script), never hand-edited.
4. Uniqueness becomes per project: connection name (normalized, as today) and connection endpoint are unique within a project only. Whether name uniqueness is enforced with a DB unique index (e.g. `name_key` like 027) or stays application-level is a design decision; the application-level check must at minimum filter by `projectId`.
5. `database/docs/database-schema.md` and `database/docs/erd.md` updated (ownership, FK, cascade, indexes, uniqueness).

### FR-2 Existing data migration (decision point — deferred to design)
Existing connections may be referenced by tags of several projects, or by none. The design must choose and document the strategy. Constraints that any choice must satisfy:
- Non-destructive: no tag, binding or connection config is lost. Deleting connections/tags is not allowed as a migration shortcut.
- Every connection used by N projects ends up as N project-owned connections (e.g. the original row kept for one deterministic project, copies with new ids for the others, and that project's tags repointed — the approach 019 used for tags), unless the design justifies an alternative.
- Unused connections (no tags) still get a deterministic owner (candidate rules: earliest-created project, a project chosen by admin before migration, etc.). Edge case: rows exist but no projects exist — must be handled without failure or data loss.
- Deterministic and safe to re-run or to run on an empty database (guards such as `IF NOT EXISTS` / column-existence checks or one-shot transactional semantics documented).
- Per-project name/endpoint uniqueness must hold after the backfill (copies keep names; conflicts are impossible because names were globally unique before).
- Runtime value caches keyed by datasource id must not leak between the original and its copies.

### FR-3 Backend API scoping
1. All datasource endpoints are project-scoped under `projects/:projectId/datasources` (design confirms final paths), protected by `ProjectAccessGuard` + `@ProjectAccess(...)`:
   - List, get, usage, test-connection, browse, read nodes: `ProjectPermission.VIEW` (assumption; browse/read additionally keep `designer.access` if the design keeps that system gate).
   - Create, update, delete: `ProjectPermission.EDIT` (assumption).
2. The global `GET/POST /datasources` and `/datasources/:id/*` routes are removed (no global list remains). `GET /projects/:id/datasources` returns only that project's connections.
3. Every service query filters by both `id` and `projectId`. A connection of another project (or a non-existent id) returns `404 Not Found` with the existing datasource message/convention (`Datasource not found`), never 403, so existence is not leaked. This applies equally to system ADMIN users (who bypass the membership guard): the route `projectId` still scopes the query.
4. Create ignores any client-supplied `projectId` in the body; ownership comes from the route.
5. `usage` and `remove` only consider the owning project (running/published guards still apply to it).
6. Tags: `POST /tags`, `POST /tags/bulk`, `PATCH /tags/:id` reject a `datasourceId` that does not belong to the tag's project with the existing `400 Datasource not found` response. Moving a tag between projects is not possible (unchanged).
7. Tag list/summary/search (`projects/:id/tags*`, `tag-list-query.ts`, `hmi/tag-search.service.ts`, runtime `runtime-access.service.ts`) filtering by `datasourceId` only ever matches the project's own connections (implicitly true once tags and connections share a project; a test must cover a foreign `datasourceId` returning an empty result).
8. Live values:
   - `NodeValuesGateway` watch messages carry `projectId`; the server verifies project VIEW access (membership or ADMIN) and that the datasource belongs to that project, otherwise refuses the watch with the gateway's existing error message format.
   - `TagValuesGateway`, tag-values controllers and runtime tag-values controllers keep their current project checks; values of a connection are only delivered through tags of its own project.
   - OPC UA session pooling in `OpcUaClientService` may stay keyed by endpoint internally, but nothing returned to a project (browse results, statuses, errors) may reference another project's datasource id, name or config.
9. Project import (`release-packages/project-import.service.ts`): preview targets and accepted `datasourceMappings[].targetId` are limited to the target project's connections; a foreign target id is rejected with the existing mapping error (`400`). Design decides how imports into a *new* project (which has no connections yet) map connections (e.g. create connections from the package, or leave unmapped as today).
10. Release/package export only includes the exporting project's connections (redacted as today).
11. Deleting a project cascades to its connections, their tags and bindings; OPC UA sessions and value caches for those connections are released.
12. The `connections.manage` system permission no longer gates connection management. The permission row is not deleted by this change (non-destructive); whether it is retired, hidden or kept is a design decision.

### FR-4 Frontend
1. `features/datasources/services/datasource.service.ts`: every function takes `projectId` and calls the project-scoped paths; `listDatasources` (global) is removed.
2. Hooks (`useDatasources`, `useDatasourceMutations`, `useOpcUaBrowser`, `useOpcUaNodeValues`, `useConnectionList`, usage/test hooks) take `projectId`; `datasourceKeys` become project-scoped (e.g. `datasourceKeys.project(projectId)…`) so cache entries of two projects never mix; mutations invalidate only the current project's keys.
3. `node-values-socket.service.ts` sends `projectId` in watch messages.
4. The global `/connections` page, its route, and the dashboard nav item are removed (route redirects to the projects list, like `projectDataSources`). Connection management lives in the project's Communication tab (`ProjectCommunicationTab`) only.
5. `useCanManageConnections` is based on the current project's permission (EDIT or higher / ADMIN) instead of `connections.manage`.
6. Import dialog (`ImportProjectDialog` + mapper/schema) shows only the target project's connections.
7. Designer, Preview and `RuntimePage.tsx` only request connection data of the current project.
8. Texts that describe connections as shared/global ("dùng chung") updated in `vi`, `en`, `zh`; delete-dialog copy no longer mentions "all projects".
9. UI changes use shadcn/ui primitives and Tailwind per `designer-web/AGENTS.md`.

## Non-Functional Requirements

- Security: isolation is enforced server-side (route-derived project + DB filter); the frontend is not trusted. No existence leak across projects (404).
- Migration safety: non-destructive, transactional, deterministic; not run by the agent on any environment.
- Performance: list per project uses the new `project_id` index; no N+1 added to list/usage.
- Compatibility: Response shape of a datasource gains `projectId`; other fields unchanged. Config stays redacted as today.

## Acceptance Criteria

1. `database/migrations/028_*.sql` adds `datasources.project_id UUID NOT NULL` with FK to `projects(id)` `ON DELETE CASCADE` and an index on `project_id`.
2. After migration on a DB where connection C has tags in projects P1 and P2, there are two connections (one per project) with identical type/config/name, each project's tags reference its own connection, and tag/binding counts are unchanged.
3. After migration, every pre-existing connection with no tags has a non-null owner chosen by the documented rule; no rows were deleted from `datasources`, `tags` or `widget_bindings`.
4. Running the migration on an empty database succeeds; the re-run/idempotency behaviour stated in the design is verified (by review or a scripted test DB, not on shared environments).
5. `schema.prisma` has `Datasource.projectId` + relation + `Project.datasources`; `prisma generate` succeeds; `npm run build` in `designer-server` passes.
6. `database-schema.md` and `erd.md` describe the new ownership and per-project uniqueness.
7. `GET /api/projects/A/datasources` returns only A's connections; a connection of B never appears.
8. `GET|PATCH|DELETE /api/projects/A/datasources/{idOfB}` and `.../{idOfB}/{usage,test-connection,browse,read}` return 404 `Datasource not found`, for both a project member of A and a system ADMIN.
9. A user without membership in A gets 403 on all `projects/A/datasources*` routes (existing guard convention); a VIEW member cannot create/update/delete (403).
10. The routes `GET/POST /api/datasources` and `/api/datasources/:id*` no longer exist (404).
11. Creating a connection named "OPC 1" in A and in B succeeds; creating a second "OPC 1" (or the same endpoint) in A returns 409 with the existing message.
12. `POST /api/tags` / `/api/tags/bulk` / `PATCH /api/tags/:id` with a `datasourceId` from another project return 400 `Datasource not found` and create/modify nothing.
13. Tag list/summary with `datasourceId` of another project returns no tags.
14. Node-values WebSocket watch with a datasource of another project (or a project the user cannot view) is refused; with own project + own datasource it streams values.
15. Project import preview lists only the target project's connections; an import mapping to a foreign connection id is rejected with 400.
16. Deleting project A removes A's connections, their tags and bindings, and releases their OPC UA sessions/caches; B's connections are untouched.
17. Frontend: no call to `/datasources` without a project prefix remains (grep), `listDatasources`/global `ConnectionsPage` and its nav item are gone, `/connections` redirects.
18. Frontend: switching between project A and B in the designer never shows A's connections in B (query keys include `projectId`; covered by a hook/service test).
19. `useCanManageConnections` returns true for EDIT/ADMIN members of the current project and false for VIEW members, independent of `connections.manage`.
20. i18n keys updated in `vi`, `en`, `zh` with matching key sets; `npm run validate` and `npm test` pass in `designer-web`.
21. Backend unit tests cover: list scoping, cross-project 404 for get/update/delete/browse/test/read/usage, per-project uniqueness, tag datasource validation, node-values gateway project check, import mapping restriction; `npm test`/lint per `designer-server/AGENTS.md` pass.

## Assumptions

- Ownership is exactly one project per connection; no sharing/linking between projects (the user explicitly wants isolation).
- Permission mapping: VIEW to see/test/browse/read, EDIT to create/update/delete. System ADMIN keeps access to every project but only through the project route.
- 404 (not 403) is the convention for a connection outside the route's project, matching `ProjectDatabaseConnection` and the guard's "resource not found".
- Two projects may legitimately configure the same OPC UA endpoint as two separate connections; an internally shared OPC UA session is acceptable if nothing project-identifying leaks.
- The global `/connections` admin page is removed rather than converted into a cross-project admin view (the request is "other projects cannot see").

## Out of Scope

- Sharing a connection between projects or copying connections between projects (beyond the one-time migration and import).
- Changes to `ProjectDatabaseConnection` (external DB connections, migration 027).
- Changes to `opcua-simulator/` behaviour and the designer-agent tools (no datasource usage found).
- New connection protocols, credential encryption changes, or OPC UA client redesign.
- Running migrations, seeds, or any destructive operation on any environment; committing or deploying.
