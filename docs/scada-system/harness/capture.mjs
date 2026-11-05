import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = await import('/Users/finepro/Workspace/fine-designer/designer-server/node_modules/playwright-core/index.mjs');

const shotsDir = path.join(__dirname, 'shots');
fs.mkdirSync(shotsDir, { recursive: true });

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 404) return true;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server at ${url} did not become ready in ${timeoutMs}ms`);
}

async function main() {
  console.log('Starting dev server on port 5191...');
  const devProc = spawn('npm', ['run', 'dev'], {
    cwd: __dirname,
    stdio: 'pipe',
  });

  devProc.stdout.on('data', (d) => process.stdout.write(`[dev] ${d}`));
  devProc.stderr.on('data', (d) => process.stderr.write(`[dev err] ${d}`));

  try {
    await waitForServer('http://127.0.0.1:5191');
    console.log('Server is ready. Launching chromium...');

    const browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error(`[browser error] ${msg.text()}`);
    });
    page.on('pageerror', (err) => console.error(`[page error] ${err.message}`));

    const routes = [
      { path: '/workshops/workshop-9', name: 'workshop-9' },
      { path: '/projects/aluminium-casting', name: 'aluminium-casting', alias: 'aluminium-overview' },
      { path: '/projects/aluminium-casting/set-1', name: 'aluminium-casting-set-1', alias: 'aluminium-set-1' },
      { path: '/projects/aluminium-casting/set-2', name: 'aluminium-casting-set-2' },
      { path: '/projects/aluminium-casting/set-3', name: 'aluminium-casting-set-3' },
      { path: '/projects/aluminium-casting/set-4', name: 'aluminium-casting-set-4', alias: 'aluminium-set-4' },
      { path: '/projects/aluminium-casting/set-5', name: 'aluminium-casting-set-5' },
      { path: '/projects/sandcore', name: 'sandcore', alias: 'sandcore-overview' },
      { path: '/projects/sandcore/set-1', name: 'sandcore-set-1' },
      { path: '/projects/sandcore/set-2', name: 'sandcore-set-2' },
      { path: '/projects/sandcore/set-3', name: 'sandcore-set-3' },
      { path: '/projects/sandcore/set-4', name: 'sandcore-set-4' },
      { path: '/login', name: 'login' },
    ];

    for (const route of routes) {
      console.log(`Navigating to ${route.path}...`);
      await page.goto(`http://127.0.0.1:5191${route.path}`, { waitUntil: 'networkidle' });
      // Short delay for React animations/state to settle
      await page.waitForTimeout(600);

      const shotPath = path.join(shotsDir, `${route.name}.png`);
      await page.screenshot({ path: shotPath, fullPage: false });
      console.log(`Saved screenshot: ${shotPath}`);

      if (route.alias) {
        const aliasPath = path.join(shotsDir, `${route.alias}.png`);
        fs.copyFileSync(shotPath, aliasPath);
      }
    }

    await browser.close();
    console.log('Finished capturing all routes.');
  } finally {
    console.log('Stopping dev server...');
    devProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('Capture failed:', err);
  process.exit(1);
});
