import { chromium } from 'playwright-core';
import { sharp } from '../../../common/utils/sharp';
import {
  RenderPreview,
  renderPreview,
  RENDER_PREVIEW_TOOL,
  RENDER_PREVIEW_CACHE,
} from './render-preview';
import { workspace, fakePrisma } from './testing/agent-fixtures';
import {
  attachReferenceImages,
  previewBeforeFinal,
  previewImages,
} from './agent-loop-context';

jest.mock('playwright-core', () => ({ chromium: { launch: jest.fn() } }));

describe('render_preview', () => {
  afterEach(() => jest.restoreAllMocks());
  function browserMock(png: Buffer) {
    const page = {
      setDefaultTimeout: jest.fn(),
      addInitScript: jest.fn(),
      goto: jest.fn(),
      waitForFunction: jest.fn(),
      locator: jest
        .fn()
        .mockReturnValue({ screenshot: jest.fn().mockResolvedValue(png) }),
    };
    const context = {
      route: jest.fn(),
      routeWebSocket: jest.fn(),
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const browser = {
      isConnected: () => true,
      newContext: jest.fn().mockResolvedValue(context),
      close: jest.fn().mockResolvedValue(undefined),
    };
    jest.mocked(chromium.launch).mockResolvedValue(browser as never);
    return { page, context, browser };
  }
  it('injects current unsaved document, captures at screen size, downsizes and reuses browser', async () => {
    const png = await sharp({
      create: { width: 1600, height: 900, channels: 4, background: '#fff' },
    })
      .png()
      .toBuffer();
    const { page, context, browser } = browserMock(png);
    const service = new RenderPreview();
    const { draft } = workspace([], fakePrisma([]));
    draft.document.screen = { width: 1600, height: 900, background: '#123456' };
    jest.mocked(chromium.launch).mockClear();
    const result = await service.render(draft);
    const metadata = await sharp(
      Buffer.from(result.image!.split(',')[1], 'base64'),
    ).metadata();
    expect(metadata.width).toBe(1024);
    expect(page.addInitScript).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        document: draft.document,
        width: 1600,
        height: 900,
      }),
    );
    expect(page.goto).toHaveBeenCalledWith(
      'http://localhost:5173/agent-render',
      expect.anything(),
    );
    expect(page.waitForFunction).toHaveBeenCalledWith(
      'window.__FINE_AGENT_RENDER_READY__ === true',
      null,
      { timeout: 15000 },
    );
    await service.render(draft);
    expect(chromium.launch).toHaveBeenCalledTimes(1);
    expect(context.close).toHaveBeenCalledTimes(2);
    await service.onModuleDestroy();
    expect(browser.close).toHaveBeenCalledTimes(1);
  });
  it('reports unavailable Chromium and retries later', async () => {
    jest
      .mocked(chromium.launch)
      .mockRejectedValue(new Error('missing browser'));
    const service = new RenderPreview();
    const { draft } = workspace([], fakePrisma([]));
    expect(await service.render(draft)).toMatchObject({
      note: expect.stringContaining('Preview unavailable'),
    });
    const { browser } = browserMock(
      await sharp({
        create: { width: 10, height: 10, channels: 4, background: '#fff' },
      })
        .png()
        .toBuffer(),
    );
    expect((await service.render(draft)).image).toMatch(
      /^data:image\/png;base64,/,
    );
    await service.onModuleDestroy();
    expect(browser.close).toHaveBeenCalled();
  });
  it('cleans contexts when the web app or ready flag fails', async () => {
    const { page, context } = browserMock(Buffer.from('unused'));
    page.waitForFunction.mockRejectedValue(new Error('ready timeout') as never);
    const service = new RenderPreview();
    expect(
      await service.render(workspace([], fakePrisma([])).draft),
    ).toMatchObject({ note: expect.stringContaining('ready timeout') });
    expect(context.close).toHaveBeenCalled();
    await service.onModuleDestroy();
  });
  it('keeps PNG out of tool text and attaches only latest render plus references', async () => {
    const { tools } = workspace([], fakePrisma([]));
    const render = jest.spyOn(renderPreview, 'render').mockResolvedValue({
      image: 'data:image/png;base64,first',
      note: 'Compare references',
    });
    const push = jest.fn();
    const record = jest.fn();
    expect(await previewBeforeFinal(tools, ['reference'], push, record)).toBe(
      true,
    );
    expect(push.mock.calls[0][0]).not.toContain('base64');
    expect(await previewBeforeFinal(tools, ['reference'], push, record)).toBe(
      false,
    );
    tools.draft.document.screen = { background: '#333' };
    render.mockResolvedValue({
      image: 'data:image/png;base64,latest',
      note: 'Compare references',
    });
    await RENDER_PREVIEW_TOOL.run({}, tools);
    const messages: unknown[] = [{ role: 'user', content: 'first' }];
    attachReferenceImages(messages, ['reference', 'old-render']);
    messages.push({ role: 'user', content: 'latest result' });
    attachReferenceImages(messages, previewImages(tools, ['reference']));
    expect(JSON.stringify(messages)).not.toContain('old-render');
    expect(JSON.stringify(messages)).not.toContain('base64,first');
    expect(JSON.stringify(messages)).toContain('base64,latest');
    expect(previewImages(tools, [])).toEqual(['data:image/png;base64,latest']);
    expect(tools.cache.get(RENDER_PREVIEW_CACHE)).toBeDefined();
  });
});
