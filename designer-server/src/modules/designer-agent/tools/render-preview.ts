import type { OnModuleDestroy } from '@nestjs/common';
import { chromium, type Browser } from 'playwright-core';
import { sharp } from '../../../common/utils/sharp';
import type { AgentDraft } from './agent-draft';
import type { AgentTool } from './agent-tool.types';

export const RENDER_PREVIEW_CACHE = 'render-preview';
export interface RenderPreviewState {
  snapshot: string;
  image?: string;
}

/** One lazy browser, isolated contexts for concurrent drafts. */
export class RenderPreview implements OnModuleDestroy {
  private browser?: Promise<Browser>;

  async onModuleDestroy() {
    const browser = this.browser;
    this.browser = undefined;
    await browser?.then((value) => value.close()).catch(() => undefined);
  }

  async render(draft: AgentDraft): Promise<{ image?: string; note: string }> {
    let context: Awaited<ReturnType<Browser['newContext']>> | undefined;
    try {
      this.browser ??= chromium
        .launch({ timeout: 15_000 })
        .catch((error: unknown) => {
          this.browser = undefined;
          throw error;
        });
      const browser = await this.browser;
      if (!browser.isConnected()) {
        this.browser = undefined;
        throw new Error('Chromium disconnected');
      }
      const width = draft.document.screen?.width ?? draft.screen.width;
      const height = draft.document.screen?.height ?? draft.screen.height;
      if (
        ![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 8192)
      )
        throw new Error('Screen dimensions must be between 1 and 8192 pixels');
      const origin = new URL(
        process.env.AI_RENDER_WEB_URL || 'http://localhost:5173',
      );
      context = await browser.newContext({
        viewport: { width, height },
        serviceWorkers: 'block',
      });
      // Renderers must never call APIs, execute writes, or fetch external resources.
      await context.routeWebSocket('**/*', (socket) => socket.close());
      await context.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (
          request.method() === 'GET' &&
          url.origin === origin.origin &&
          !url.pathname.startsWith('/api/') &&
          !url.pathname.startsWith('/runtime-api/')
        )
          await route.continue();
        else await route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      await page.addInitScript(
        (payload) => {
          Object.assign(window, { __FINE_AGENT_RENDER__: payload });
        },
        {
          document: draft.document,
          projectId: draft.screen.projectId,
          width,
          height,
        },
      );
      await page.goto(new URL('/agent-render', origin).href, {
        timeout: 15_000,
        waitUntil: 'domcontentloaded',
      });
      await page.waitForFunction(
        'window.__FINE_AGENT_RENDER_READY__ === true',
        null,
        { timeout: 15_000 },
      );
      const png = await page
        .locator('[data-agent-render-stage]')
        .screenshot({ type: 'png', animations: 'disabled', timeout: 15_000 });
      const buffer = await sharp(png)
        .resize({ width: Math.min(width, 1024), withoutEnlargement: true })
        .png()
        .toBuffer();
      return {
        image: `data:image/png;base64,${buffer.toString('base64')}`,
        note: 'Current draft preview attached. Compare it with the reference images; fix differences in layout, proportions, colors and labels before final.',
      };
    } catch (error) {
      return {
        note: `Preview unavailable (browser or render web app): ${error instanceof Error ? error.message.slice(0, 240) : 'unknown error'}. Continue the draft and mention that visual verification was unavailable.`,
      };
    } finally {
      await context?.close().catch(() => undefined);
    }
  }
}

export const renderPreview = new RenderPreview();
export const RENDER_PREVIEW_TOOL: AgentTool = {
  name: 'render_preview',
  kind: 'read',
  args: '{}',
  description:
    'Render the CURRENT unsaved draft to an image for visual comparison with reference images before final.',
  async run(_args, { draft, cache }) {
    const snapshot = JSON.stringify(draft.document);
    const result = await renderPreview.render(draft);
    cache.set(RENDER_PREVIEW_CACHE, {
      snapshot,
      image: result.image,
    } satisfies RenderPreviewState);
    return { note: result.note, rendered: Boolean(result.image) };
  },
};
