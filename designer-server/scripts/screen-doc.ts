/**
 * Screen documents from the command line, for agents and scripts that build
 * screens without the Designer UI or an MCP token.
 *
 *   npm run screen:doc -- get <screen> [--out doc.json]
 *   npm run screen:doc -- put <screen> <doc.json> [--base <revision>]
 *   npm run screen:doc -- set-html <screen> <widget> <page.html> [--minify] [--file-name name.html] [--save-html out.html] [--dry-run]
 *
 * <screen> is a screen id, or its exact name (add --project <id> when names repeat).
 * <widget> is the id or exact name of an HTML widget of that screen.
 *
 * Writes go through DocumentsService.save, like a save in the Designer: the
 * document is validated, the revision AND screens.design_version are bumped
 * (an open Designer tab with an older copy then gets a conflict instead of
 * silently saving its stale copy over this one), and the widgets table is
 * projected. Editing screen_documents with SQL skips all of that.
 *
 * `put` refuses a document whose `revision` (or --base) is not the stored one:
 * run `get` again and redo the change. Publish in the Designer afterwards, the
 * runtime only serves published releases.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PrismaClient } from '@prisma/client';
import { MAX_INLINE_HTML_LENGTH } from '../src/common/validation/widget-code';
import type { PrismaService } from '../src/database/prisma.service';
import type { ScreenDocument } from '../src/hmi-core';
import { ComponentLibraryService } from '../src/modules/hmi/component-library.service';
import { DocumentsService } from '../src/modules/hmi/documents.service';

const HTML_COMPONENT = 'builtin:legacy.HTML';

/**
 * The tag-name scanner the Designer runs when HTML is saved, loaded at run
 * time (tsx) so the server's typecheck does not follow it into designer-web.
 */
type HtmlTagScan = { names: string[]; writes: Set<string>; dynamic: boolean };
const SCANNER =
  '../../designer-web/src/features/project-code/utils/html-tag-refs.utils';
async function scanHtmlTagNames(source: string): Promise<HtmlTagScan> {
  const scanner = (await import(SCANNER)) as {
    scanHtmlTagNames: (source: string) => HtmlTagScan;
  };
  return scanner.scanHtmlTagNames(source);
}

type EsbuildTransform = (
  code: string,
  options: Record<string, unknown>,
) => Promise<{ code: string }>;
/** esbuild is not a direct dependency; the copy tsx runs on is always there. */
const { transform } = createRequire(require.resolve('tsx/package.json'))(
  'esbuild',
) as { transform: EsbuildTransform };

interface Options {
  positional: string[];
  flags: Map<string, string | true>;
}

function parseArgs(argv: string[]): Options {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags.set(arg.slice(2), next);
      i++;
    } else flags.set(arg.slice(2), true);
  }
  return { positional, flags };
}

function flag(options: Options, name: string): string | undefined {
  const value = options.flags.get(name);
  return typeof value === 'string' ? value : undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveScreen(
  prisma: PrismaClient,
  ref: string,
  projectId?: string,
): Promise<{ id: string; name: string; projectId: string }> {
  const select = { id: true, name: true, projectId: true } as const;
  if (UUID.test(ref)) {
    const screen = await prisma.screen.findUnique({
      where: { id: ref },
      select,
    });
    if (screen) return screen;
  }
  const matches = await prisma.screen.findMany({
    where: { name: ref, ...(projectId ? { projectId } : {}) },
    select,
  });
  if (matches.length === 1) return matches[0];
  throw new Error(
    matches.length
      ? `Screen name "${ref}" is used by ${matches.length} screens: add --project <id>`
      : `Screen not found: ${ref}`,
  );
}

/** Minifies the <style> and <script type="module"|plain> blocks and the markup whitespace. */
async function minifyHtml(html: string): Promise<string> {
  const swap = async (pattern: RegExp, loader: 'css' | 'js'): Promise<void> => {
    const blocks = [...html.matchAll(pattern)];
    for (const block of blocks) {
      const [whole, open, body] = block;
      if (!body.trim()) continue;
      const isModule = /type\s*=\s*["']module["']/.test(open);
      const { code } = await transform(body, {
        loader,
        minify: true,
        ...(loader === 'js'
          ? { format: isModule ? 'esm' : undefined, target: 'es2022' }
          : {}),
      });
      html = html.replace(
        whole,
        () =>
          `${open}${code.trim()}</${loader === 'css' ? 'style' : 'script'}>`,
      );
    }
  };
  await swap(/(<style[^>]*>)([\s\S]*?)<\/style>/g, 'css');
  // JSON/importmap scripts are data: leave them.
  await swap(
    /(<script(?![^>]*type\s*=\s*["'](?:importmap|application\/json)["'])[^>]*>)([\s\S]*?)<\/script>/g,
    'js',
  );
  return html.replace(/>\s+</g, '><').replace(/\n\s*/g, '\n');
}

async function cmdGet(
  prisma: PrismaClient,
  docs: DocumentsService,
  options: Options,
) {
  const [ref] = options.positional;
  if (!ref) throw new Error('Usage: get <screen> [--out doc.json]');
  const screen = await resolveScreen(prisma, ref, flag(options, 'project'));
  const loaded = await docs.load(screen.id);
  const row = await prisma.screen.findUniqueOrThrow({
    where: { id: screen.id },
    select: { designVersion: true },
  });
  const json = JSON.stringify(loaded.document, null, 1);
  const out = flag(options, 'out');
  if (out) writeFileSync(out, json);
  else process.stdout.write(json + '\n');
  const nodes = Object.keys(loaded.document.nodes ?? {}).length;
  console.error(
    JSON.stringify({
      screenId: screen.id,
      name: screen.name,
      projectId: screen.projectId,
      revision: loaded.revision,
      designVersion: row.designVersion,
      nodes,
      out: out ?? null,
    }),
  );
}

async function save(
  docs: DocumentsService,
  screenId: string,
  base: number,
  document: ScreenDocument,
) {
  const result = await docs.save(screenId, base, document, undefined);
  console.log(
    JSON.stringify(
      {
        saved: true,
        screenId,
        revision: result.revision,
        warnings: result.warnings,
      },
      null,
      1,
    ),
  );
}

async function cmdPut(
  prisma: PrismaClient,
  docs: DocumentsService,
  options: Options,
) {
  const [ref, file] = options.positional;
  if (!ref || !file)
    throw new Error('Usage: put <screen> <doc.json> [--base <revision>]');
  const screen = await resolveScreen(prisma, ref, flag(options, 'project'));
  const document = JSON.parse(readFileSync(file, 'utf8')) as ScreenDocument;
  const base = Number(flag(options, 'base') ?? document.revision);
  if (!Number.isInteger(base))
    throw new Error(
      'The document has no revision: pass --base <revision> (from get)',
    );
  await save(docs, screen.id, base, document);
}

type DocNode = {
  id: string;
  name?: string;
  component?: { id: string };
  props?: Record<string, unknown>;
};

async function cmdSetHtml(
  prisma: PrismaClient,
  docs: DocumentsService,
  options: Options,
) {
  const [ref, widgetRef, file] = options.positional;
  if (!ref || !widgetRef || !file)
    throw new Error(
      'Usage: set-html <screen> <widget> <page.html> [--minify] [--file-name name.html] [--dry-run]',
    );
  const screen = await resolveScreen(prisma, ref, flag(options, 'project'));
  const loaded = await docs.load(screen.id);
  const nodes = loaded.document.nodes as unknown as Record<string, DocNode>;
  const candidates = Object.values(nodes).filter(
    (node) =>
      node.component?.id === HTML_COMPONENT &&
      (node.id === widgetRef || node.name === widgetRef),
  );
  if (candidates.length !== 1)
    throw new Error(
      candidates.length
        ? `Several HTML widgets are named "${widgetRef}": use the id`
        : `No HTML widget "${widgetRef}" on ${screen.name}. HTML widgets: ${
            Object.values(nodes)
              .filter((n) => n.component?.id === HTML_COMPONENT)
              .map((n) => `${n.id} "${n.name}"`)
              .join(', ') || 'none'
          }`,
    );
  const node = candidates[0];

  let html = readFileSync(file, 'utf8');
  const original = html.length;
  if (options.flags.has('minify')) html = await minifyHtml(html);
  if (html.length > MAX_INLINE_HTML_LENGTH)
    throw new Error(
      `HTML is ${html.length} characters, the limit is ${MAX_INLINE_HTML_LENGTH}${options.flags.has('minify') ? '' : ' (try --minify)'}`,
    );

  const saveHtml = flag(options, 'save-html');
  if (saveHtml) writeFileSync(saveHtml, html);

  const scan = await scanHtmlTagNames(html);
  const tags = await prisma.tag.findMany({
    where: { projectId: screen.projectId, name: { in: scan.names } },
    select: { id: true, name: true },
  });
  const byName = new Map<string, string[]>();
  for (const tag of tags)
    byName.set(tag.name, [...(byName.get(tag.name) ?? []), tag.id]);
  const refs = [];
  const missing: string[] = [];
  const ambiguous: string[] = [];
  for (const name of scan.names) {
    const ids = byName.get(name) ?? [];
    if (ids.length === 1)
      refs.push({
        name,
        tagId: ids[0],
        ...(scan.writes.has(name) ? { write: true as const } : {}),
      });
    else (ids.length ? ambiguous : missing).push(name);
  }

  node.props = {
    ...(node.props ?? {}),
    source: 'template',
    htmlSource: html,
    htmlFileName:
      flag(options, 'file-name') ??
      (node.props?.htmlFileName as string | undefined) ??
      file.split('/').pop(),
    htmlTagRefs: refs,
  };
  const report = {
    widget: node.id,
    chars: html.length,
    originalChars: original,
    tagRefs: refs.length,
    missingTags: missing,
    ambiguousTags: ambiguous,
    dynamicTagNames: scan.dynamic,
  };
  console.error(JSON.stringify(report));
  if (options.flags.has('dry-run')) return;
  await save(docs, screen.id, loaded.revision, loaded.document);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const options = parseArgs(rest);
  const prisma = new PrismaClient();
  const service = prisma as unknown as PrismaService;
  const docs = new DocumentsService(
    service,
    new ComponentLibraryService(service),
  );
  try {
    if (command === 'get') await cmdGet(prisma, docs, options);
    else if (command === 'put') await cmdPut(prisma, docs, options);
    else if (command === 'set-html') await cmdSetHtml(prisma, docs, options);
    else
      throw new Error(
        'Commands: get | put | set-html (see the header of scripts/screen-doc.ts)',
      );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const response = (error as { response?: unknown })?.response;
  console.error(
    response
      ? JSON.stringify(response, null, 1)
      : error instanceof Error
        ? error.message
        : error,
  );
  process.exitCode = 1;
});
