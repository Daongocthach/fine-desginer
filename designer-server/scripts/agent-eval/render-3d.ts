import './env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { chromium } from 'playwright-core';
import { AppModule } from '../../src/app.module';
import { DesignerAgentService } from '../../src/modules/designer-agent/designer-agent.service';

async function main() {
  const [screenId, out, wait = '15000'] = process.argv.slice(2);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const agent = app.get(DesignerAgentService, { strict: false });
  const { draft } = await (agent as any).proposals.agentWorkspace(screenId);
  await app.close();
  if (process.argv[5]) for (const w of draft.document.widgets) if (w.type === 'MODEL_3D') w.config.camera = JSON.parse(process.argv[5]);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const { width, height } = draft.screen;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
  await page.addInitScript((payload) => Object.assign(window, { __FINE_AGENT_RENDER__: payload }), {
    document: draft.document, projectId: draft.screen.projectId, width, height,
  });
  await page.goto('http://localhost:5173/agent-render', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__FINE_AGENT_RENDER_READY__ === true', null, { timeout: 20000 });
  await page.waitForTimeout(Number(wait));
  await page.locator('[data-agent-render-stage]').screenshot({ path: out });
  await browser.close();
  console.log('ok');
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
