/** Run with npx tsx scripts/scada-pages/visual-diff.ts from designer-server. */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { sharp } from '../../src/common/utils/sharp';
import { PrismaService } from '../../src/database/prisma.service';
import { DocumentsService } from '../../src/modules/hmi/documents.service';
import { ComponentLibraryService } from '../../src/modules/hmi/component-library.service';
import { PAGES, PROJECT_ID, VIEWPORT } from './model';
import {
  comparePixels,
  composeWidgets,
  renderWidgets,
} from './visual-diff.utils';
async function main() {
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(
      new URL(process.env.DATABASE_URL ?? '').hostname,
    )
  )
    throw new Error('Only local database is supported');
  const output = resolve(__dirname, '../../../docs/scada-system/diff');
  await mkdir(output, { recursive: true });
  const prisma = new PrismaClient(),
    service = prisma as unknown as PrismaService;
  const docs = new DocumentsService(
    service,
    new ComponentLibraryService(service),
  );
  const browser = await chromium.launch({ headless: true });
  try {
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: PROJECT_ID },
    });
    if (project.name !== 'SCADA_SYSTEM') throw new Error('Unexpected project');
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
    });
    const reference = await context.newPage(),
      screens = [];
    for (const spec of PAGES) {
      const screen = await prisma.screen.findFirstOrThrow({
        where: { projectId: PROJECT_ID, name: spec.name },
        orderBy: { createdAt: 'asc' },
      });
      const loaded = await docs.load(screen.id);
      const masterId = (screen.config as { masterScreenId?: string } | null)
        ?.masterScreenId;
      const master =
        masterId && masterId !== screen.id
          ? await docs.load(masterId)
          : undefined;
      const widgets = composeWidgets(
        renderWidgets(loaded.document),
        master ? renderWidgets(master.document) : [],
      );
      const page = await context.newPage(),
        errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(
        (payload) => Object.assign(window, { __FINE_AGENT_RENDER__: payload }),
        {
          document: { screen: loaded.document.screen, widgets },
          projectId: PROJECT_ID,
          ...VIEWPORT,
        },
      );
      await page.goto('http://localhost:4173/agent-render', {
        waitUntil: 'networkidle',
      });
      await page.waitForFunction(
        'window.__FINE_AGENT_RENDER_READY__ === true',
        null,
        { timeout: 30000 },
      );
      const brokenImages = await page.evaluate(
        '[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src)',
      );
      const designer = await page
        .locator('[data-agent-render-stage]')
        .screenshot({ animations: 'disabled' });
      await reference.goto(`http://127.0.0.1:5191${spec.route}`, {
        waitUntil: 'networkidle',
      });
      await reference.evaluate('document.fonts.ready');
      const original = await reference.screenshot({ animations: 'disabled' });
      const raw = (b: Buffer) =>
        sharp(b).flatten({ background: '#fff' }).ensureAlpha().raw().toBuffer();
      const originalRaw = await raw(original),
        designerRaw = await raw(designer);
      const result = comparePixels(
        originalRaw,
        designerRaw,
        VIEWPORT.width,
        VIEWPORT.height,
      );
      const sidebarRaw = (buffer: Buffer) =>
        Buffer.concat(
          Array.from({ length: VIEWPORT.height }, (_, y) =>
            buffer.subarray(
              y * VIEWPORT.width * 4,
              (y * VIEWPORT.width + 260) * 4,
            ),
          ),
        );
      const sidebarMismatchPercent = comparePixels(
        sidebarRaw(originalRaw),
        sidebarRaw(designerRaw),
        260,
        VIEWPORT.height,
      ).mismatchPercent;
      const regions = [];
      for (const r of result.regions) {
        const points = [0.2, 0.5, 0.8].flatMap((x) =>
          [0.2, 0.5, 0.8].map((y) => ({
            x: r.x + r.width * x,
            y: r.y + r.height * y,
          })),
        );
        const elements = await reference.evaluate(
          `(points => [...new Map(points.flatMap(p=>document.elementsFromPoint(p.x,p.y).map(el=>{const r=el.getBoundingClientRect();return {tag:el.tagName,id:el.id,class:el.getAttribute('class'),text:el.textContent.trim().slice(0,120),x:r.x,y:r.y,width:r.width,height:r.height}})).map(el=>[JSON.stringify(el),el])).values()])(${JSON.stringify(points)})`,
        );
        const hits = widgets.filter(
          (w) =>
            w.visible &&
            (w.position.x ?? 0) < r.x + r.width &&
            (w.position.y ?? 0) < r.y + r.height &&
            (w.position.x ?? 0) + w.position.width > r.x &&
            (w.position.y ?? 0) + w.position.height > r.y,
        );
        regions.push({
          ...r,
          harnessElements: elements,
          designerWidgets: hits.map((w) => ({
            id: w.id,
            name: w.name,
            type: w.type,
            position: w.position,
          })),
        });
      }
      await writeFile(resolve(output, `${spec.name}.designer.png`), designer);
      await writeFile(resolve(output, `${spec.name}.reference.png`), original);
      await sharp(result.heatmap, { raw: { ...VIEWPORT, channels: 4 } })
        .png()
        .toFile(resolve(output, `${spec.name}.diff.png`));
      screens.push({
        name: spec.name,
        route: spec.route,
        mismatchPercent: result.mismatchPercent,
        sidebarMismatchPercent,
        regions,
        errors,
        brokenImages,
      });
      console.log(`${spec.name}: ${result.mismatchPercent.toFixed(3)}%`);
      await page.close();
    }
    const report =
      JSON.stringify(
        {
          projectId: PROJECT_ID,
          viewport: VIEWPORT,
          threshold: 0.1,
          metric: 'RGB RMS; connected 16px tiles ranked by mismatched pixels',
          generatedAt: new Date().toISOString(),
          screens,
        },
        null,
        2,
      ) + '\n';
    try {
      await access(resolve(output, 'before.json'));
    } catch {
      await writeFile(resolve(output, 'before.json'), report);
    }
    await writeFile(resolve(output, 'report.json'), report);
  } finally {
    await browser.close();
    await prisma.$disconnect();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
