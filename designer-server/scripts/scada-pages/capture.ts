import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import type { PrismaClient } from '@prisma/client';
import type { ElementHandle, Page } from 'playwright-core';
import { extractPage } from '../../src/modules/designer-agent/web-import/extract';
import { mapExtraction } from '../../src/modules/designer-agent/web-import/mapping';
import type { AssetsService } from '../../src/modules/hmi/assets.service';
import { navigation, PROJECT_ID, VIEWPORT } from './model';
import { expandSidebarButtons, correctFrames, measureStyles } from './frames';
import type { Extraction } from '../../src/modules/designer-agent/web-import/types';

export function correctTextRange(item: Extraction['elements'][number]) {
  if (item.role !== 'text') return;
  const line = Number.parseFloat(item.style.lineHeight);
  if (Number.isFinite(line) && item.rect.height < line * 1.4) {
    item.rect.y += (item.rect.height - line) / 2;
    item.rect.height = line;
  }
}

export async function capture(
  page: Page,
  selector: string,
  prisma: PrismaClient,
  assets: AssetsService,
) {
  const extraction = await extractPage(
    {
      evaluate: (source: string) => page.evaluate(expandSidebarButtons(source)),
    } as Page,
    selector,
  );
  await measureStyles(page, selector, extraction);
  // Range rectangles describe the font's ink box, not its CSS line box.
  // Recover the line origin before handing text to the native flex renderer.
  for (const item of extraction.elements) {
    correctTextRange(item);
    // Capture SVGs with their actual stroke/style instead of relying on icon aliases.
    const handle = await page.evaluateHandle(`(({selector,index}) => {
      const root = document.querySelector(selector);
      return [root,...root.querySelectorAll('*')][index];
    })(${JSON.stringify({ selector, index: item.index })})`);
    const node = handle.asElement() as ElementHandle | null;
    if (!node) throw new Error('Extracted element disappeared');
    const imageButton = item.role === 'button' && (await node.$('img'));
    if (item.role === 'icon' || imageButton) item.role = 'image';
    if (imageButton)
      extraction.notes.push(
        'Image-bearing buttons are rasterized with their labels.',
      );
    if (item.role !== 'image') {
      await handle.dispose();
      continue;
    }
    // Composite button captures include labels, so keep a content-specific name.
    const src = await node.getAttribute('src');
    const buffer = await node.screenshot({ type: 'png' });
    const name =
      src && !src.startsWith('data:')
        ? basename(new URL(src, page.url()).pathname)
        : `scada-${item.icon ?? 'visual'}-${createHash('sha256').update(buffer).digest('hex').slice(0, 16)}.png`;
    let asset = await prisma.projectAsset.findFirst({
      where: { projectId: PROJECT_ID, name },
      orderBy: { createdAt: 'asc' },
    });
    if (!asset) {
      const user = await prisma.user.findFirstOrThrow({
        orderBy: { createdAt: 'asc' },
      });
      asset = await assets.upload(
        PROJECT_ID,
        { buffer, originalname: name } as Express.Multer.File,
        user.id,
      );
    }
    item.assetUrl = `/uploads/projects/${PROJECT_ID}/assets/${asset.id}.webp`;
    await handle.dispose();
  }
  // fit:none still translates relative to root; give it the root's absolute origin.
  const mapped = mapExtraction(
    extraction,
    { x: 0, y: 0, ...VIEWPORT },
    {
      fit: 'none',
      region: extraction.root,
    },
  );
  mapped.widgets = correctFrames(extraction, mapped.widgets);
  return mapped;
}

export async function links(
  page: Page,
  selector: string,
  routes: Map<string, string>,
) {
  const measured =
    (await page.evaluate(`(selector => [...document.querySelectorAll(selector)]
    .flatMap(root => [...(root.matches('a,button') ? [root] : []), ...root.querySelectorAll('a,button')]).map(el => {
      const r = el.getBoundingClientRect();
      return { x:r.x,y:r.y,width:r.width,height:r.height,href:el.getAttribute('href'),
        text:el.textContent.trim(),cls:el.className,disabled:el.disabled };
    }))(${JSON.stringify(selector)})`)) as {
      x: number;
      y: number;
      width: number;
      height: number;
      href: string | null;
      text: string;
      cls: string;
      disabled: boolean;
    }[];
  return measured.flatMap((link, index) => {
    let route = link.href;
    if (link.text === 'Workshop 9') route = '/workshops/workshop-9';
    if (link.text === 'Sign Out') route = '/login';
    if (link.cls.includes('sandcore-back-button')) route = '/projects/sandcore';
    const target = routes.get(route ?? '');
    if (!target || link.disabled || !link.width || !link.height) return [];
    return [
      {
        type: 'RECTANGLE',
        name: `navigation${index}`,
        visible: true,
        locked: false,
        position: {
          x: link.x,
          y: link.y,
          width: link.width,
          height: link.height,
        },
        config: {
          fill: 'transparent',
          background: 'transparent',
          stroke: 'transparent',
          borderWidth: 0,
        },
        bindings: [],
        actions: [navigation(target)],
      },
    ];
  });
}
