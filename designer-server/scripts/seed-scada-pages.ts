/** Run: cd designer-server && npx tsx scripts/seed-scada-pages.ts */
import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { PrismaService } from '../src/database/prisma.service';
import type { LegacyWidget } from '../src/hmi-core';
import { AssetsService } from '../src/modules/hmi/assets.service';
import { ComponentLibraryService } from '../src/modules/hmi/component-library.service';
import { DocumentsService } from '../src/modules/hmi/documents.service';
import { capture, links } from './scada-pages/capture';
import {
  countsOf,
  legacyWidgets,
  navigation,
  PAGES,
  PROJECT_ID,
  VIEWPORT,
} from './scada-pages/model';
import { saveWidgets } from './scada-pages/persistence';
async function main() {
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(
      new URL(process.env.DATABASE_URL ?? '').hostname,
    )
  )
    throw new Error('Only local database is supported');
  const prisma = new PrismaClient();
  const service = prisma as unknown as PrismaService;
  const docs = new DocumentsService(
    service,
    new ComponentLibraryService(service),
  );
  const assets = new AssetsService(service, new ConfigService());
  const browser = await chromium.launch({ headless: true });
  try {
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: PROJECT_ID },
    });
    if (
      project.name !== 'SCADA_SYSTEM' ||
      project.screenWidth !== 1920 ||
      project.screenHeight !== 1080
    )
      throw new Error('Unexpected project');
    const names = [
      'Login',
      ...PAGES.map((p) => p.name),
      ...['Workshop', 'Aluminium', 'Sandcore'].map((n) => `Layout - ${n}`),
    ];
    const screens = new Map<string, string>();
    for (const [index, name] of names.entries()) {
      let screen = await prisma.screen.findFirst({
        where: { projectId: PROJECT_ID, name },
        orderBy: { createdAt: 'asc' },
      });
      if (!screen && name === 'Login')
        throw new Error('Existing Login required');
      screen ??= await prisma.screen.create({
        data: { projectId: PROJECT_ID, name, ...VIEWPORT },
      });
      // Screen listing uses isStartup DESC, createdAt ASC (no sortOrder field).
      await prisma.screen.update({
        where: { id: screen.id },
        data: {
          ...VIEWPORT,
          createdAt: new Date(Date.UTC(2026, 0, 1) + index * 1000),
          isStartup: name === 'Login',
        },
      });
      screens.set(name, screen.id);
    }
    const routes = new Map(PAGES.map((p) => [p.route, screens.get(p.name)!]));
    routes.set('/login', screens.get('Login')!);
    const page = await browser.newPage({ viewport: VIEWPORT });
    const report: Record<string, unknown> = {};
    for (const section of ['Workshop', 'Aluminium', 'Sandcore']) {
      const spec = PAGES.find((p) => p.layout === section)!;
      await page.goto(`http://127.0.0.1:5191${spec.route}`, {
        waitUntil: 'networkidle',
      });
      await page.evaluate('document.fonts.ready');
      await page.evaluate(
        `document.querySelectorAll('.sidebar .active').forEach(el => el.classList.remove('active'))`,
      );
      const mapped = await capture(page, '.sidebar', prisma, assets);
      const background = (await page.evaluate(
        `(() => { const s = getComputedStyle(document.body); return s.backgroundImage + ' ' + s.backgroundColor; })()`,
      )) as string;
      const widgets = legacyWidgets([
        {
          type: 'RECTANGLE',
          name: 'pageBackground',
          position: { x: 0, y: 0, ...VIEWPORT },
          config: {
            background,
            fill: 'transparent',
            stroke: 'transparent',
            borderWidth: 0,
          },
          bindings: [],
          actions: [],
        },
        ...mapped.widgets,
        ...(await links(page, '.sidebar', routes)),
      ]);
      const name = `Layout - ${section}`,
        id = screens.get(name)!;
      await prisma.screen.update({ where: { id }, data: { config: {} } });
      report[name] = {
        ...(await saveWidgets(prisma, docs, id, widgets as LegacyWidget[])),
        types: countsOf(widgets),
        notes: mapped.notes,
      };
    }
    for (const spec of PAGES) {
      await page.goto(`http://127.0.0.1:5191${spec.route}`, {
        waitUntil: 'networkidle',
      });
      await page.evaluate('document.fonts.ready');
      const mapped = await capture(page, '.main-content', prisma, assets);
      const overlay = [];
      const notes = new Set(mapped.notes);
      const active = page.locator('.sidebar .active');
      for (let i = 0; i < (await active.count()); i++) {
        await active
          .nth(i)
          .evaluate(
            (el, value) => el.setAttribute('data-seed-active', value),
            String(i),
          );
        const selected = await capture(
          page,
          `[data-seed-active="${i}"]`,
          prisma,
          assets,
        );
        overlay.push(
          ...selected.widgets.map((widget) => ({
            ...widget,
            config: { ...widget.config, shadowSize: 'none' },
          })),
        );
        selected.notes.forEach((note) => notes.add(note));
      }
      const widgets = legacyWidgets([
        ...mapped.widgets,
        ...overlay,
        ...(await links(page, '.main-content,.sidebar .active', routes)),
      ]);
      const id = screens.get(spec.name)!;
      await prisma.screen.update({
        where: { id },
        data: {
          config: { masterScreenId: screens.get(`Layout - ${spec.layout}`)! },
        },
      });
      report[spec.name] = {
        route: spec.route,
        ...(await saveWidgets(prisma, docs, id, widgets as LegacyWidget[])),
        types: countsOf(widgets),
        notes: [...notes],
      };
      console.log(`${spec.name}: ${widgets.length} widgets`);
    }
    const login = await docs.load(screens.get('Login')!);
    const signIn = Object.values(login.document.nodes).find(
      (node) => node.name === 'signInButton' || node.props?.text === 'Sign In',
    );
    if (!signIn) throw new Error('Sign In button not found');
    const legacyActions =
      (signIn.meta?.legacyActions as Array<{ action?: string }>) ?? [];
    const hasScriptAction =
      legacyActions.some((a) => a.action === 'RUN_SCRIPT') ||
      (signIn.actions ?? []).some((a) => a.type === ('script' as never));
    if (!hasScriptAction) {
      const action = navigation(screens.get('Workshop 9')!);
      signIn.actions = [
        {
          id: action.id,
          event: 'click',
          type: 'navigate',
          target: action.target,
          config: {},
        },
      ];
      await docs.save(
        screens.get('Login')!,
        login.revision,
        login.document,
        undefined,
      );
    }
    const checked = await docs.check(
      PROJECT_ID,
      (await docs.load(screens.get('Login')!)).document,
    );
    if (checked.issues.some((i) => i.severity === 'error'))
      throw new Error('Login check failed');
    const loginWidgets = await prisma.widget.findMany({
      where: { screenId: screens.get('Login')! },
      select: { type: true },
    });
    report.Login = {
      types: countsOf(loginWidgets),
      notes: [],
      widgets: await prisma.widget.count({
        where: { screenId: screens.get('Login')! },
      }),
      issues: checked.issues,
    };
    await writeFile(
      resolve(__dirname, '../../docs/scada-system/diff/seed-report.json'),
      JSON.stringify(
        {
          projectId: PROJECT_ID,
          viewport: VIEWPORT,
          screenOrder: names,
          screens: report,
          visualGaps: [
            'Native shadow presets approximate CSS shadows.',
            'CSS pseudo elements are omitted.',
            'Mock values are static; process controls have no live bindings.',
            'Native fonts and control rendering may differ slightly.',
          ],
        },
        null,
        2,
      ) + '\n',
    );
  } finally {
    await browser.close();
    await prisma.$disconnect();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
