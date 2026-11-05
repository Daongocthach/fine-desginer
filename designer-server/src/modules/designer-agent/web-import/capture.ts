import {
  chromium,
  type Browser,
  type Page,
  type ElementHandle,
} from 'playwright-core';
import { sharp } from '../../../common/utils/sharp';
import { extractPage } from './extract';
import { fetchPinned, authorizeUrl } from './security';
import type { ImportArgs, ExtractedElement } from './types';

export async function capturePage(
  args: ImportArgs,
  upload: (buffer: Buffer, item: ExtractedElement) => Promise<string>,
) {
  let browser: Browser | undefined;
  const deadline = Date.now() + 15_000;
  const blocked = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = async () => {
    browser = await chromium.launch({ timeout: 15_000 });
    if (Date.now() >= deadline) {
      await browser.close();
      throw new Error('Web import timed out');
    }
    const context = await browser.newContext({
      viewport: args.viewport,
      serviceWorkers: 'block',
      acceptDownloads: false,
    });
    await context.routeWebSocket('**/*', (socket) => socket.close());
    await context.route('**/*', async (route) => {
      try {
        const url = route.request().url();
        if (url.startsWith('data:')) {
          await route.continue();
          return;
        }
        if (args.html || route.request().method() !== 'GET') {
          blocked.add(
            'Some source network requests were blocked by the import policy.',
          );
          await route.abort();
          return;
        }
        const response = await fetchPinned(
          url,
          process.env.AI_WEB_IMPORT_ALLOWED_HOSTS ?? '',
          Math.max(1, deadline - Date.now()),
        );
        await route.fulfill(response);
      } catch {
        blocked.add(
          'Some source resources or destinations failed validation or fetching.',
        );
        await route.abort().catch(() => undefined);
      }
    });
    const page: Page = await context.newPage();
    page.setDefaultTimeout(15_000);
    if (args.html !== undefined) {
      // Disabling JS also disables canvas rendering in Chromium (empty canvases
      // then have zero size). CSP blocks source scripts while preserving the
      // browser's normal rendering of native controls and visual elements.
      await page.setContent(
        `<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'">${args.html}`,
        { waitUntil: 'load' },
      );
    }
    else {
      await authorizeUrl(
        args.url!,
        process.env.AI_WEB_IMPORT_ALLOWED_HOSTS ?? '',
      );
      await page.goto(args.url!, { waitUntil: 'networkidle', timeout: 15_000 });
    }
    const extraction = await extractPage(page, args.selector);
    if (!(extraction.root.width > 0 && extraction.root.height > 0))
      throw new Error('Import root is empty');
    extraction.notes.push(...blocked);
    for (const item of extraction.elements) {
      if (item.role !== 'image') continue;
      // Screenshot the rendered element: supports SVG/canvas, avoids a second untrusted fetch.
      const node = await page.evaluateHandle(
        `(({selector,index}) => { const root = document.querySelector(selector); return [root,...root.querySelectorAll('*')][index]; })(${JSON.stringify({ selector: args.selector, index: item.index })})`,
      );
      const handle = node.asElement() as ElementHandle | null;
      if (!handle) throw new Error('Source element disappeared during capture');
      const buffer = await handle.screenshot({
        type: 'png',
        timeout: Math.max(1, deadline - Date.now()),
      });
      item.assetUrl = await upload(buffer, item);
    }
    const preview = await page
      .locator(args.selector)
      .screenshot({ type: 'png', timeout: Math.max(1, deadline - Date.now()) });
    const sourcePreview = (
      await sharp(preview)
        .resize({ width: 800, withoutEnlargement: true })
        .png()
        .toBuffer()
    ).toString('base64');
    return {
      extraction,
      sourcePreview,
      finalUrl: args.url ? page.url() : undefined,
    };
  };
  try {
    return await Promise.race([
      work(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          void browser?.close();
          reject(new Error('Web import timed out after 15s'));
        }, 15_000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    await browser?.close();
  }
}
