import { Injectable, Logger } from '@nestjs/common';
import { Router, type Request, type Response } from 'express';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../../database/prisma.service';
import { isUuid } from '../../hmi-core';
import { ReleasesService } from '../hmi/releases.service';
import { renderRuntimeIndex } from './release-builder.service';
import { ReleaseStorage } from './release-storage';

export const RUNTIME_TEMPLATE_BASE = '/runtime-template/';
const YEAR_SECONDS = 31_536_000;
/**
 * The runtime document gets its own policy: custom code widgets run in
 * sandboxed frames that inherit the parent's CSP, so script sources are
 * governed by the frame's own policy. Plugins stay restricted. Embedding is
 * allowed from any origin so one runtime can show another (e.g. a webview
 * widget on another runtime port); helmet's X-Frame-Options is dropped too.
 */
const RUNTIME_CSP = "frame-ancestors *; object-src 'none'; base-uri 'self'";

/**
 * Serves the Runtime outside `/api`:
 *
 * - `GET /runtime/:projectId[/...]`: entry (index.html) of the active release,
 *   never cached, so the stable URL always opens the active release and a
 *   reload of a screen route works.
 * - `GET /runtime-releases/:projectId/:releaseId/...`: static files of a READY
 *   release's dist/ (immutable, long cache). Old releases stay available so
 *   open tabs can still lazy-load their own chunks.
 * - `GET /runtime-template/...`: the shared Runtime template, used for
 *   releases without a dist (LEGACY) and projects never built.
 *
 * Published runtime access is public; the runtime API enforces publication bounds:
 * these files contain no project data besides the release's media.
 */
@Injectable()
export class RuntimeSiteService {
  private readonly logger = new Logger(RuntimeSiteService.name);
  private readonly readyReleases = new Set<string>();
  private readonly indexCache = new Map<string, string>();
  private readonly rootModeReleases = new Map<string, boolean>();
  private templateCache: { mtimeMs: number; html: string } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly releases: ReleasesService,
    private readonly storage: ReleaseStorage,
  ) {}

  portMiddleware(): (req: Request, res: Response, next: () => void) => void {
    return (req, res, next) => {
      this.handlePortRequest(req, res, next).catch((error: unknown) => {
        this.logger.error(
          `Runtime port request failed: ${this.storage.sanitize(String(error))}`,
        );
        if (!res.headersSent) this.unavailable(res);
      });
    };
  }

  async handlePortRequest(
    req: Request,
    res: Response,
    next: () => void,
  ): Promise<void> {
    const rawPort = req.headers['x-fine-runtime-port'];
    if (!rawPort) return next();

    const portStr = Array.isArray(rawPort) ? rawPort[0] : rawPort;
    const port = parseInt(portStr.trim(), 10);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return next();
    }

    const path = req.path || '/';
    const bypassPrefixes = [
      '/api/',
      '/uploads/',
      '/runtime/',
      '/runtime-releases/',
      '/runtime-template/',
    ];
    if (
      bypassPrefixes.some(
        (prefix) => path === prefix.slice(0, -1) || path.startsWith(prefix),
      )
    ) {
      return next();
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      this.notFound(res);
      return;
    }

    const project = await this.prisma.project.findUnique({
      where: { runtimePort: port },
      select: { id: true },
    });

    if (!project) {
      res
        .status(404)
        .type('text/html; charset=utf-8')
        .setHeader('Cache-Control', 'no-store')
        .send(
          '<!doctype html><html lang="vi"><meta charset="utf-8"><title>FineDesign Runtime</title>' +
            '<body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0">' +
            '<p>Cổng này chưa gắn với project nào.</p></body></html>',
        );
      return;
    }

    await this.entry(project.id, res, true);
  }

  router(): Router {
    const router = Router();
    const entry = (req: Request, res: Response) =>
      void this.entry(req.params.projectId as string, res);
    router.get('/runtime/:projectId', entry);
    router.get('/runtime/:projectId/{*rest}', entry);
    router.get(
      '/runtime-releases/:projectId/:releaseId/{*file}',
      (req, res) =>
        void this.releaseFile(
          req.params.projectId as string,
          req.params.releaseId as string,
          (req.params.file as unknown as string[] | undefined) ?? [],
          res,
        ),
    );
    router.get(
      '/runtime-template/{*file}',
      (req, res) =>
        void this.templateFile(
          (req.params.file as unknown as string[] | undefined) ?? [],
          res,
        ),
    );
    return router;
  }

  /**
   * @param rootMode served at `/` of a dedicated runtime port: releases built
   * before root mode existed fall back to the shared template, which has it.
   */
  async entry(projectId: string, res: Response, rootMode = false) {
    if (!isUuid(projectId)) return this.notFound(res);
    try {
      const releaseId = await this.releases
        .activeId(projectId)
        .catch(() => null);
      const useRelease =
        releaseId &&
        (!rootMode || (await this.supportsRootMode(projectId, releaseId)));
      const html =
        (useRelease && (await this.releaseIndex(projectId, releaseId))) ||
        (await this.templateIndex(projectId));
      if (!html) return this.unavailable(res);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Security-Policy', RUNTIME_CSP);
      res.removeHeader('X-Frame-Options');
      res.setHeader('X-Fine-Release', releaseId ?? 'none');
      res.status(200).send(html);
    } catch (error) {
      this.logger.error(
        `Runtime entry of ${projectId} failed: ${this.storage.sanitize(String(error))}`,
      );
      this.unavailable(res);
    }
  }

  /** Whether a release's Runtime build can run at `/` (runtime-build.json `features`). */
  private async supportsRootMode(projectId: string, releaseId: string) {
    const key = `${projectId}/${releaseId}`;
    const cached = this.rootModeReleases.get(key);
    if (cached !== undefined) return cached;
    let supported = false;
    try {
      const build = JSON.parse(
        await readFile(
          join(this.storage.distDir(projectId, releaseId), 'runtime-build.json'),
          'utf8',
        ),
      ) as { features?: unknown };
      supported =
        Array.isArray(build.features) && build.features.includes('root-mode');
    } catch {
      supported = false;
    }
    if (this.rootModeReleases.size > 500) this.rootModeReleases.clear();
    this.rootModeReleases.set(key, supported);
    return supported;
  }

  /** index.html of a READY release with a dist, or null (LEGACY, missing folder). */
  async releaseIndex(
    projectId: string,
    releaseId: string,
  ): Promise<string | null> {
    const key = `${projectId}/${releaseId}`;
    const cached = this.indexCache.get(key);
    if (cached) return cached;
    if (!(await this.isReady(projectId, releaseId))) return null;
    try {
      const html = await readFile(
        join(this.storage.distDir(projectId, releaseId), 'index.html'),
        'utf8',
      );
      if (this.indexCache.size > 500) this.indexCache.clear();
      this.indexCache.set(key, html);
      return html;
    } catch {
      this.logger.warn(
        `Release ${releaseId} is READY but its dist is missing; serving the Runtime template`,
      );
      return null;
    }
  }

  /** Shared template entry for a project (LEGACY or unbuilt releases). Null when the template is missing. */
  async templateIndex(projectId: string): Promise<string | null> {
    const file = join(this.storage.templateDir, 'index.html');
    try {
      const { mtimeMs } = await stat(file);
      if (!this.templateCache || this.templateCache.mtimeMs !== mtimeMs)
        this.templateCache = { mtimeMs, html: await readFile(file, 'utf8') };
    } catch {
      return null;
    }
    return renderRuntimeIndex(this.templateCache.html, {
      base: RUNTIME_TEMPLATE_BASE,
      projectId,
      releaseId: '',
    });
  }

  private async isReady(projectId: string, releaseId: string) {
    const key = `${projectId}/${releaseId}`;
    if (this.readyReleases.has(key)) return true;
    const row = await this.prisma.projectPublication.findUnique({
      where: { id: releaseId },
      select: { projectId: true, status: true },
    });
    // READY releases are immutable, so a positive answer can be cached.
    if (row?.projectId !== projectId || row.status !== 'READY') return false;
    if (this.readyReleases.size > 5000) this.readyReleases.clear();
    this.readyReleases.add(key);
    return true;
  }

  async releaseFile(
    projectId: string,
    releaseId: string,
    segments: string[],
    res: Response,
  ) {
    if (
      !isUuid(projectId) ||
      !isUuid(releaseId) ||
      !this.safeSegments(segments)
    )
      return this.notFound(res);
    try {
      if (!(await this.isReady(projectId, releaseId)))
        return this.notFound(res);
    } catch {
      return this.unavailable(res);
    }
    const path = segments.join('/');
    const entry = path === 'index.html';
    if (entry) res.removeHeader('X-Frame-Options');
    res.sendFile(
      path,
      {
        root: this.storage.distDir(projectId, releaseId),
        dotfiles: 'deny',
        // Every file of a release is immutable; the entry is re-read through /runtime/.
        maxAge: entry ? 0 : YEAR_SECONDS * 1000,
        immutable: !entry,
        headers: entry
          ? {
              'Cache-Control': 'no-store',
              'Content-Security-Policy': RUNTIME_CSP,
            }
          : undefined,
      },
      (error) => {
        if (error && !res.headersSent) this.notFound(res);
      },
    );
  }

  async templateFile(segments: string[], res: Response) {
    if (!this.safeSegments(segments)) return this.notFound(res);
    const path = segments.join('/');
    if (path === 'runtime-build.json' || path === 'index.html')
      return this.notFound(res);
    const hashed = path.startsWith('assets/');
    res.sendFile(
      path,
      {
        root: this.storage.templateDir,
        dotfiles: 'deny',
        maxAge: hashed ? YEAR_SECONDS * 1000 : 0,
        immutable: hashed,
        headers: hashed ? undefined : { 'Cache-Control': 'no-cache' },
      },
      (error) => {
        if (error && !res.headersSent) this.notFound(res);
      },
    );
  }

  private safeSegments(segments: string[]) {
    return (
      segments.length > 0 &&
      segments.length <= 12 &&
      segments.every(
        (segment) =>
          /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,200}$/.test(segment) &&
          segment !== '..',
      )
    );
  }

  private notFound(res: Response) {
    res.status(404).type('text/plain').send('Not found');
  }

  private unavailable(res: Response) {
    res
      .status(503)
      .type('text/html')
      .setHeader('Cache-Control', 'no-store')
      .send(
        '<!doctype html><html lang="vi"><meta charset="utf-8"><title>FineDesign Runtime</title>' +
          '<body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0">' +
          '<p>Runtime chưa sẵn sàng. / Runtime is not available.</p></body></html>',
      );
  }
}
