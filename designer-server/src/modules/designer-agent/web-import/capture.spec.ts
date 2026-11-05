import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { capturePage } from './capture';
import { extractPage } from './extract';
import { mapExtraction } from './mapping';

describe('web import Chromium integration', () => {
  let available = false;
  beforeAll(async () => {
    try {
      const browser = await chromium.launch();
      await browser.close();
      available = true;
    } catch (error) {
      console.warn(
        'Skipping Chromium integration: browser cannot launch',
        String(error),
      );
    }
  });
  it('imports a small login HTML with native controls and no script/network execution', async () => {
    if (!available) return;
    const upload = jest
      .fn()
      .mockResolvedValue('/uploads/projects/p/assets/visual.webp');
    const captured = await capturePage(
      {
        selector: 'body',
        viewport: { width: 800, height: 600 },
        html: `
      <style>body{margin:0;background:#eee} form{position:absolute;left:100px;top:50px;width:300px;padding:20px;background:white;border:1px solid #ddd;border-radius:12px}
      label,input,button{display:block}h1{text-transform:uppercase} .hidden{display:none}</style>
      <form><h1>Sign in</h1><label>Email<input type=email placeholder="Your email"></label>
      <label>Password<input type=password value="secret" placeholder="Password"></label>
      <button>Continue <svg class="lucide lucide-shield-check" width=16 height=16></svg></button>
      <canvas width=20 height=20></canvas><span class=hidden>Invisible</span></form>
      <svg width=1 height=1 onload="document.body.innerHTML='event executed'" style="display:none"></svg>
      <script src="data:text/javascript,document.body.innerHTML='external executed'"></script>
      <script>document.body.innerHTML='executed'</script>`,
      },
      upload,
    );
    expect(
      captured.extraction.elements.find((e) => e.text === 'SIGN IN'),
    ).toBeDefined();
    expect(
      captured.extraction.elements.some((e) => e.text === 'Invisible'),
    ).toBe(false);
    expect(captured.extraction.elements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: 'button', icon: 'shield-check' }),
        expect.objectContaining({
          role: 'image',
          name: 'canvas',
          rect: expect.objectContaining({ width: 20, height: 20 }),
        }),
      ]),
    );
    const mapped = mapExtraction(
      captured.extraction,
      { x: 0, y: 0, width: 800, height: 600 },
      { fit: 'none' },
    );
    expect(mapped.counts.INPUT).toBe(2);
    expect(mapped.counts.BUTTON).toBe(1);
    expect(mapped.counts.IMAGE).toBe(1);
    expect(
      mapped.widgets.find((w) => w.type === 'BUTTON')?.config,
    ).toMatchObject({ icon: 'shield-check' });
    expect(JSON.stringify(mapped.widgets)).not.toContain('secret');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(
      Buffer.from(captured.sourcePreview, 'base64').subarray(1, 4).toString(),
    ).toBe('PNG');
  }, 30_000);
  it('rejects oversized DOMs rather than silently truncating', async () => {
    if (!available) return;
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.setContent('<div></div>'.repeat(1501));
      await expect(extractPage(page, 'body')).rejects.toThrow('1500');
    } finally {
      await browser.close();
    }
  }, 30_000);
  it('follows allowed redirects, blocks unapproved redirects and never forwards cookies', async () => {
    if (!available) return;
    const received: (string | undefined)[] = [];
    const server = createServer((req, res) => {
      received.push(req.headers.cookie);
      if (req.url === '/start') {
        res.writeHead(302, {
          location: '/login',
          'set-cookie': 'token=secret',
        });
        res.end();
      } else if (req.url === '/blocked') {
        res.writeHead(302, { location: 'http://169.254.169.254/metadata' });
        res.end();
      } else {
        res.setHeader('content-type', 'text/html');
        res.end('<body><h1>Login</h1></body>');
      }
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Missing server address');
    const origin = `http://127.0.0.1:${address.port}`;
    const previous = process.env.AI_WEB_IMPORT_ALLOWED_HOSTS;
    process.env.AI_WEB_IMPORT_ALLOWED_HOSTS = `127.0.0.1:${address.port}`;
    try {
      const result = await capturePage(
        {
          url: origin + '/start',
          selector: 'body',
          viewport: { width: 800, height: 600 },
        },
        jest.fn(),
      );
      expect(result.finalUrl).toBe(origin + '/login');
      expect(result.extraction.elements.some((e) => e.text === 'Login')).toBe(
        true,
      );
      expect(received.every((cookie) => cookie === undefined)).toBe(true);
      await expect(
        capturePage(
          {
            url: origin + '/blocked',
            selector: 'body',
            viewport: { width: 800, height: 600 },
          },
          jest.fn(),
        ),
      ).rejects.toThrow();
      const before = received.length;
      await capturePage(
        {
          html: `<body>Offline<img src="${origin}/image"></body>`,
          selector: 'body',
          viewport: { width: 800, height: 600 },
        },
        jest.fn().mockResolvedValue('/asset.webp'),
      );
      expect(received).toHaveLength(before);
    } finally {
      if (previous === undefined)
        delete process.env.AI_WEB_IMPORT_ALLOWED_HOSTS;
      else process.env.AI_WEB_IMPORT_ALLOWED_HOSTS = previous;
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  }, 30_000);
});
