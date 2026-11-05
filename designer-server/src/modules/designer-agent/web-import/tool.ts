import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssetsService } from '../../hmi/assets.service';
import { paletteDefinitions, WIDGET_LIMIT } from '../tools/agent-tool-data';
import type { AgentTool } from '../tools/agent-tool.types';
import { capturePage } from './capture';
import { mapExtraction } from './mapping';
import type { Box, ImportArgs } from './types';

export const WEB_IMPORT_GUIDE =
  'Use import_web_design to rebuild a supplied URL or HTML as native editable FINE widgets using rendered geometry and computed styles. URL fetching requires AI_WEB_IMPORT_ALLOWED_HOSTS; HTML has networking and scripts disabled. Choose a root selector and viewport, and fit scale/center/none with an optional target region. Review the returned counts, final URL, unsupported-style notes and sourcePreview PNG; password mode, pseudo-elements and arbitrary visuals have native fidelity limits. The screen change is a draft proposal; raster visuals are stored as project assets.';
function box(raw: unknown, viewport = false): Box {
  if (!raw || typeof raw !== 'object')
    throw new BadRequestException('Invalid import geometry');
  const value = raw as Record<string, unknown>;
  const result = {
    x: viewport ? 0 : value.x,
    y: viewport ? 0 : value.y,
    width: value.width,
    height: value.height,
  };
  for (const [key, n] of Object.entries(result))
    if (
      typeof n !== 'number' ||
      !Number.isFinite(n) ||
      (['width', 'height'].includes(key) && (n < 1 || n > 8192))
    )
      throw new BadRequestException('Invalid import geometry');
  return result as Box;
}
export function parseImportArgs(
  raw: Record<string, unknown>,
  screen: { width: number; height: number },
): ImportArgs {
  if ((typeof raw.url === 'string') === (typeof raw.html === 'string'))
    throw new BadRequestException('Supply exactly one of url or html');
  if (
    raw.html !== undefined &&
    (typeof raw.html !== 'string' ||
      raw.html.length > 2_000_000 ||
      !raw.html.trim())
  )
    throw new BadRequestException('HTML must be nonempty and at most 2 MB');
  if (
    raw.url !== undefined &&
    (typeof raw.url !== 'string' || raw.url.length > 4096)
  )
    throw new BadRequestException('Invalid URL');
  if (
    raw.selector !== undefined &&
    (typeof raw.selector !== 'string' ||
      !raw.selector.trim() ||
      raw.selector.length > 1000)
  )
    throw new BadRequestException('Invalid selector');
  if (
    raw.fit !== undefined &&
    !['scale', 'center', 'none'].includes(String(raw.fit))
  )
    throw new BadRequestException('Invalid fit');
  const viewport = box(
    raw.viewport ?? {
      width: screen.width || 1440,
      height: screen.height || 900,
    },
    true,
  );
  return {
    url: raw.url as string | undefined,
    html: raw.html as string | undefined,
    selector: (raw.selector as string) ?? 'body',
    viewport: {
      width: Math.round(viewport.width),
      height: Math.round(viewport.height),
    },
    fit: raw.fit as ImportArgs['fit'],
    region: raw.region === undefined ? undefined : box(raw.region),
  };
}
export const IMPORT_WEB_DESIGN_TOOL: AgentTool = {
  name: 'import_web_design',
  kind: 'propose',
  description: WEB_IMPORT_GUIDE,
  args: '{url?:string,html?:string,selector?:string,viewport?:{width:number,height:number},fit?:"scale"|"center"|"none",region?:{x:number,y:number,width:number,height:number}}',
  async run(raw, context) {
    const args = parseImportArgs(raw, context.draft.screen);
    const assets = new AssetsService(context.prisma, new ConfigService());
    const captured = await capturePage(args, async (buffer, item) => {
      const file = {
        buffer,
        originalname: `${item.name.slice(0, 100)}.png`,
      } as Express.Multer.File;
      // Tool context has no authenticated user id; keep optional asset attribution unset.
      const asset = await assets.upload(
        context.draft.screen.projectId,
        file,
        undefined!,
      );
      return asset.url;
    });
    const mapped = mapExtraction(
      captured.extraction,
      { x: 0, y: 0, ...context.draft.screen },
      args,
      context.draft.widgets.map((w) => w.name ?? ''),
    );
    if (mapped.widgets.length + context.draft.widgets.length > WIDGET_LIMIT)
      throw new BadRequestException(`Maximum ${WIDGET_LIMIT} widgets`);
    const catalog = new Set(
      (await paletteDefinitions(context)).map((d) => d.type),
    );
    for (const widget of mapped.widgets)
      if (!catalog.has(widget.type))
        throw new BadRequestException(
          `Widget type unavailable: ${widget.type}`,
        );
    const ids = context.draft.addWidgets(mapped.widgets);
    context.draft.relayout();
    return {
      ids,
      counts: mapped.counts,
      rootBox: captured.extraction.root,
      fit: mapped.fit,
      scale: mapped.scale,
      notes: mapped.notes,
      finalUrl: captured.finalUrl,
      sourcePreview: captured.sourcePreview,
    };
  },
};
