# Design review (round 3): Database Connections (Phase 1)

Reviewed: `design.md` (now containing §11.1, the round-2 responses) against `requirements.md` and `spec.md` (spec wins on conflicts). I re-checked repo claims against the source and read `tedious@20.3.3` from an `npm pack` into `/tmp/dbrev` (outside the repo). I ran no builds or tests.

Verdict: CHANGES_REQUESTED (0 HIGH, 2 MEDIUM, 3 NIT)

All 8 round-2 findings are resolved as described in §11.1. That covers `serverErrorNumbers` with the precedence rules and tests, the explicit `ALLOW_SAME_AS_VI`, removal of the pg timeout message, the `createSession`-throws path, `activeCount`, the single fingerprinted test state, the `@ValidateIf` optional fields with a standalone Update DTO, and MySQL 1044 → `DATABASE_NOT_FOUND`. The round-3 pass found two new blocking gaps. The SQL Server `whenClosed()` can miss a `'close'` event that has already fired. Override defaults can silently downgrade TLS while the saved password is sent.

## Findings

### 1. MEDIUM: SQL Server `whenClosed()` can wait for a `'close'`/`'end'` that already fired

Where: §4.5 SQL Server, `createSession` ("Lưu thêm `socketRef`: sau khi `connect` thành công, `connection.socket` … được gắn `once('close', markClosed)`") and `whenClosed()` ("nếu đã có `connection.socket` → resolve khi socket phát `'close'`; nếu chưa từng có socket … → resolve khi `'end'` phát"). §4.4 `releaseWhenClosed`.

Problem, verified in `tedious/lib/connection.js` 20.3.3:

- `this.socket = socket` is assigned at L1128 during `initialiseConnection` and is never cleared. `cleanupConnection()` (L1195–1215) calls `closeConnection()`, which runs `socket.destroy()`, then emits `'end'` once on `process.nextTick`.
- In the design, a `'close'` listener (and therefore `markClosed`) exists only after a *successful* connect. On the main failure paths (phase timeout during prelogin/login, `ELOGIN`, `EENCRYPT`, server reset), `whenClosed()` is first called from `releaseWhenClosed`, after `await closeBounded(...)`. By then the socket may already have emitted `'close'`, or `'end'` already fired, and `once(...)` never resolves. The slot is then held for the full `CLEANUP_TIMEOUT_MS`, and a false `release-before-closed` warn is logged on ordinary failures.
- This breaks the §9.1 adapter-lifecycle case 1 assertion that the slot is released within `connectTimeoutMs + 1000 ms` for the tedious adapter, depending on event-loop timing. The flakiness comes from the design, not the implementation.
- The two descriptions also conflict: listener attached on connect success vs listener attached at `whenClosed()` time.

Fix: make the closed state sticky, recorded by listeners that exist before any event can fire, and check it synchronously.

```ts
// sql-server.adapter.ts session
private socketClosed = false
private endEmitted = false
createSession(): connection.once('end', () => { this.ended = true; this.endEmitted = true; this.maybeMarkClosed() })
// After every point where connection.socket may have been newly assigned
// (connect callback, and inside destroy()/close() before acting):
private trackSocket() {
  const s = connection.socket
  if (!s || this.trackedSocket === s) return
  this.trackedSocket = s
  if (s.closed) this.socketClosed = true            // stream `closed` getter (Node ≥18): 'close' already emitted
  else s.once('close', () => { this.socketClosed = true; this.maybeMarkClosed() })
}
private maybeMarkClosed() {
  // Closed = 'end' emitted AND (no socket was ever assigned OR the tracked socket closed)
  if (this.endEmitted && (!connection.socket || this.socketClosed)) this.markClosed()
}
whenClosed() { this.trackSocket(); this.maybeMarkClosed(); return this.closedPromise }
```

Rule: `whenClosed()` must resolve immediately if the condition already holds. Never attach a listener for an event that may already have fired without first checking `socket.closed`. Apply the same rule to pg and mysql2 (their `rawSocket.once('close')` is attached in `createSession`, so it already satisfies this; say so explicitly). Add a test with mocked tedious: emit `'end'` and the socket `'close'` before `whenClosed()` is called, then assert `whenClosed()` resolves within the same tick and no `release-before-closed` warn is logged.

### 2. MEDIUM: Override defaults can turn TLS off while sending the saved password, contradicting FR-E4

Where: §3.2 `DatabaseConnectionTestOverrideDto extends DatabaseConnectionConfigDto` (`tlsEnabled`, `tlsVerifyCertificate`, `connectTimeoutMs` optional with service defaults `false`/`true`/`10000`) and §4.1 `testSaved` step 3. Requirements FR-E4: "`override: { type, host, port, databaseName, username, tlsEnabled, tlsVerifyCertificate, connectTimeoutMs, password? }` … mọi field kết nối bắt buộc trừ password".

Problem: the design makes the three fields optional in the override. Suppose a saved connection has `tlsEnabled: true` and a client sends an override that omits `tlsEnabled` and `password`. The service defaults to `tlsEnabled: false` and sends the *decrypted saved password* over an unencrypted connection. This is a silent TLS downgrade of a stored credential, in the area spec D.8 protects ("Không âm thầm chuyển sang kết nối không mã hóa"). It also contradicts the requirements' "all connection fields required" rule. The FE always sends all fields, so the gap is in the BE contract, which must not rely on the client.

Fix (choose this one): declare the override fields as required. `DatabaseConnectionTestOverrideDto` becomes a standalone class, or extends a `RequiredConnectionConfigDto`, in which `tlsEnabled` is `@IsBoolean()`, `tlsVerifyCertificate` is `@IsBoolean()`, and `connectTimeoutMs` is `@IsInt() @Min(1000) @Max(60000) @IsDivisibleBy(1000)`, all without `@ValidateIf`. `password?` keeps `@ValidateIf(v !== undefined)`. A missing field returns 400. Keep the optional+default behavior only for Create and Draft, where the password comes from the same request. Add `dto-validation.spec` cases: an override missing each of the three fields → 400. Update the §3.2 text and the Swagger example.

### 3. NIT: `normalizeTls` and default order differ between §3.2 and §4.1

Where: §3.2 ("apply defaults in `toResolved` … then `normalizeTls`") vs §4.1 step 3 (`toResolved(normalizeTls(override), password)`, which normalizes before defaults). If `normalizeTls` runs on undefined fields, `{ tlsVerifyCertificate: false }` with `tlsEnabled` omitted stays `false` after the default `tlsEnabled = false` is applied. There is no runtime impact, because the adapters ignore verify when TLS is off, but the invariant in §8 is violated. Finding 2 removes the override case, but Draft still has it.

Fix: use one helper `resolveConfig(dto, password)` that applies the defaults first and then `normalizeTls`. Use it for create, draft and override, and change §4.1 step 3 to `config = resolveConfig(override, password)`.

### 4. NIT: The header still says "bản sửa lần 1"

Where: the first paragraph of `design.md` says it is revision 1 after a review with "1 HIGH, 2 MEDIUM, 6 NIT", but §11.1 contains the round-2 responses. Fix: "Bản sửa lần 2; phản hồi round 1 ở mục 11, round 2 ở mục 11.1."

### 5. NIT: Reading the intent in `useOpenProjectDesigner` is unspecified

Where: §6.2 says `useOpenProjectDesigner` forwards the intent with `navigate(paths.designer(id), { replace: true, state: … })`. The current hook (`features/projects/hooks/useOpenProjectDesigner.ts`) has no `useLocation`, and it has two `navigate(paths.designer…)` call sites: the existing startup screen, and `createScreen().then(...)`. Fix: state "read `readProjectPanelIntent(useLocation().state)` once inside the hook, and pass `state` on **both** `navigate(paths.designer(...))` calls". Add a hook test for the create-screen branch.

## Verified assumptions

- Round-2 fixes are present at the cited locations: §4.5/§4.6 (`serverErrorNumbers`, ELOGIN precedence, wrapped error with fixed message, tests `[4060,18456]`, `[18456,4060]`, `[18456]`, `[]`, `[50000]`), §6.5 (`ALLOW_SAME_AS_VI`; I spot-checked the table: the five allowlisted keys are the only en=vi entries, and zh differs everywhere), §4.6 (only the pg SSL message fallback remains), §4.4 (`createSession` throw → immediate `release()`, `activeCount(projectId?)`), §6.4 (single `FormTestState`), §3.2 (`@ValidateIf` for optional fields, standalone `UpdateDatabaseConnectionDto`, defaults only in the service), §4.6 (MySQL 1044 → `DATABASE_NOT_FOUND`).
- tedious 20.3.3: `socket` is declared on `Connection` (`connection.d.ts` L803: `socket: undefined | net.Socket`), so `connection.socket` access is typed. `cleanupConnection` destroys the socket and emits `'end'` once via `nextTick`, guarded by `closed`. `initialiseConnection` destroys the socket in its outer `catch`.
- Backend conventions: `ProjectAccess(permission, resource)` and `PROJECT_ACCESS_KEY` exist (`common/decorators/project-access.decorator.ts`). `ProjectAccessGuard` resolves `'project'` from `:projectId`, bypasses system `ADMIN`, and caps `OPERATOR` at VIEW. `UserThrottlerGuard` with `@UseGuards` + `@Throttle` is the documented per-route pattern (`runtime-tag-values.controller.ts`, and `ThrottlerModule.forRoot` in `app.module.ts`), and it is not a global guard, so there is no double counting. `CurrentUser`/`AuthUser` exist. `HttpExceptionFilter` passes `getResponse()` through as `message`, which matches `{ message: { message, code } }`, and FE `extractErrorCode` reads `body.message.code`. ADMIN is the permission used for project configuration (`projects.controller.ts` PATCH/DELETE). Jest `testRegex` `.*\.spec\.ts$`, `supertest` ^7.1.4 and Express 5 are present. `DatasourcesModule` is in `AppModule`. The latest migrations are `20261010000000_…` and `026_…`, so `20261011000000`/`027` are correct. `project-tag-list.dto.ts` and `tag-list-query.ts` exist.
- `accessPermission` is computed server-side as `'ADMIN'` for system ADMIN and for the owner (`projects.service.ts` ~L361), so `canManage = accessPermission === 'ADMIN'` matches the guard.
- Frontend conventions: `routes.ts` (`ROUTE_PATTERNS`, `paths.project`, `paths.designer`, `ROUTES.projects`), the router group `PermissionRoute designerAccess` with `lazyRoute` and `projectDashboard`, and `DesignerProjectSidebar` (`TABS` with `communication`/`Cable` followed by `tags`/`Database`, a raw `<button>` rail, `w-[86px]` nav, `projectTabsAria`, `screenId` prop, `setDataManagerOpen`/`setLocalizationDialogOpen`/`setAccessOpen`) all exist. So do the Badge variants `info`/`offline`/`active`/`destructive`, the Button sizes `icon-sm`/`icon-xs`, and the helpers `useDebouncedValue`, `FormSelect`, `useFieldError`, `validationMessage`, `requiredText`, `secretText`, `integerInRange`, `formatDateParts`, `PAGE_SIZE_OPTIONS`, `ListPagination`/`PaginationControls` (`itemsLabel`), `EmptyState`, `ErrorBanner`, `LoadingState`, `FormErrorAlert`, `SearchField`, `useDesignerPreferences`, `extractErrorCode`, `getErrorMessage`, `withQuery`, `useProject` and `projects.backToProjects`. There is no i18n key collision: the existing `database` key at vi.ts L641 is under `systemHealth`, not `designer.sidebar`.
- Placement: Database is a sibling `route` item directly after `communication`, it is not persisted as a sidebar tab, and it uses `DatabaseZap`, distinct from the existing `Database` icon of "Biến". Datasource/OPC UA are untouched (new table, new module only).
- Public response, `configVersion` conditional `updateMany`, no write on override, AES-256-GCM with AAD, no key fallback, 503 when the key is missing and startup failure when the key is invalid, `projectId` in every `where`: all as verified in round 2 and unchanged.

## Unverified or wrong assumptions

- Wrong: SQL Server `whenClosed()` reliably observes socket `'close'`/`'end'` when attached late (finding 1).
- Contradicts requirements FR-E4: the override connection fields are optional with defaults (finding 2).
- Unverified (read from source only): tedious late completion in the DNS/TCP-pending stages and `performReRouting` socket replacement. Re-routing only happens with Azure SQL gateways, which are out of scope, so this is acceptable as a documented limitation.
- Unverified (acceptable, flagged in the design for handover): real-server behavior of all three drivers.
