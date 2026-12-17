/**
 * Exports the Three.js factory page (`NhaMay_A2410028_3D.factory.source.html`)
 * to a binary GLB with unique, semantic node names per line, machine and robot,
 * then verifies the exported GLB by reloading it with GLTFLoader.
 *
 * Usage (from designer-server/):
 *   npx tsx scripts/factory-glb/export.ts [--lod hi|lo] [--no-walls]
 *     [--source "<path/to/source.html>"]
 *     [--out "<path/to/output.glb>"]
 *     [--nodes-out "<path/to/output.nodes.json>"]
 */
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import {
  modelPartTree,
  type ModelPart,
} from '../../src/modules/hmi/model-parts';

interface CliOptions {
  sourceHtml: string;
  outGlb: string;
  outNodes: string;
  lod: 'hi' | 'lo';
  includeWalls: boolean;
}

interface MachineExportInfo {
  line: string;
  type: string;
  model: string;
  op: string;
  center: [number, number, number];
  min: [number, number, number];
  max: [number, number, number];
  sourceBox?: {
    center: [number, number, number];
    min: [number, number, number];
    max: [number, number, number];
  };
  sourcePos?: [number, number, number];
}

interface RobotExportInfo {
  line: string;
  brand: string;
  center: [number, number, number];
  min: [number, number, number];
  max: [number, number, number];
}

interface ExportSummary {
  byteLength: number;
  lod: 'hi' | 'lo';
  machineCount: number;
  sourceMachineCount: number;
  robotCount: number;
  expectedMachines: Record<string, MachineExportInfo>;
  expectedRobots: Record<string, RobotExportInfo>;
  groups: string[];
}

interface VerifySummary {
  totalNodes: number;
  meshNodes: number;
  totalTriangles: number;
  unnamedCount: number;
  duplicateNames: string[];
  foundMachines: number;
  expectedMachineCount: number;
  missingMachines: string[];
  machineBboxDiffs: { id: string; delta: number }[];
  maxMachineDeltaMeters: number;
  maxSourcePosOffsetXZ: number;
  sourcePosOutliers: { id: string; dxz: number }[];
  foundRobots: number;
  missingRobots: string[];
  robotBboxDiffs: { id: string; delta: number }[];
  maxRobotDeltaMeters: number;
}

interface BrowserExporterModule {
  exportPlantToServer: (options: {
    lod: 'hi' | 'lo';
    includeWalls: boolean;
  }) => Promise<ExportSummary>;
  verifyExportedGlb: (expected: ExportSummary) => Promise<VerifySummary>;
}

const SERVER_ROOT = resolve(__dirname, '../..');
const WORKSPACE_ROOT = resolve(SERVER_ROOT, '..');
const BROWSER_EXPORTER_PATH = resolve(__dirname, 'browser-export.mjs');
const BROWSER_HELPERS_PATH = resolve(__dirname, 'browser-helpers.mjs');

function parseCli(argv: string[]): CliOptions {
  const flags = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags.set(arg.slice(2), next);
      i++;
    } else {
      flags.set(arg.slice(2), true);
    }
  }
  const flagStr = (key: string) => {
    const value = flags.get(key);
    return typeof value === 'string' ? value : undefined;
  };
  const lodRaw = flagStr('lod') ?? 'hi';
  if (lodRaw !== 'hi' && lodRaw !== 'lo') {
    throw new Error(`Invalid --lod "${lodRaw}" (expected "hi" or "lo")`);
  }
  const outGlb = resolve(
    flagStr('out') ??
      resolve(WORKSPACE_ROOT, 'Claude outputs/VCAST_Plant_A2410028_named.glb'),
  );
  const outNodes = resolve(
    flagStr('nodes-out') ?? outGlb.replace(/\.glb$/i, '.nodes.json'),
  );
  return {
    sourceHtml: resolve(
      flagStr('source') ??
        resolve(
          WORKSPACE_ROOT,
          'Claude outputs/NhaMay_A2410028_3D.factory.source.html',
        ),
    ),
    outGlb,
    outNodes,
    lod: lodRaw,
    includeWalls: !flags.has('no-walls'),
  };
}

function collectPartNames(parts: ModelPart[], acc: string[] = []): string[] {
  for (const part of parts) {
    acc.push(part.name);
    collectPartNames(part.children, acc);
  }
  return acc;
}

async function startLocalServer(
  sourceHtmlPath: string,
  outGlbPath: string,
): Promise<{
  server: http.Server;
  port: number;
  getUploadedGlb: () => Buffer | null;
}> {
  const htmlContent = await readFile(sourceHtmlPath, 'utf8');
  const exporterScript = await readFile(BROWSER_EXPORTER_PATH, 'utf8');
  const helpersScript = await readFile(BROWSER_HELPERS_PATH, 'utf8');
  let uploadedGlb: Buffer | null = null;

  const server = http.createServer((req, res) => {
    const rawUrl = req.url ?? '/';
    const pathname = decodeURIComponent(rawUrl.split('?')[0]);

    if (req.method === 'POST' && pathname === '/__export') {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        uploadedGlb = Buffer.concat(chunks);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, bytes: uploadedGlb.byteLength }));
      });
      return;
    }

    if (pathname === '/__exporter.mjs') {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
      });
      res.end(exporterScript);
      return;
    }

    if (pathname === '/__helpers.mjs') {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
      });
      res.end(helpersScript);
      return;
    }

    if (pathname === '/__verify.glb') {
      if (!existsSync(outGlbPath)) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'model/gltf-binary',
        'Access-Control-Allow-Origin': '*',
      });
      createReadStream(outGlbPath).pipe(res);
      return;
    }

    if (pathname.startsWith('/uploads/')) {
      const assetPath = resolve(SERVER_ROOT, '.' + pathname);
      if (
        !assetPath.startsWith(resolve(SERVER_ROOT, 'uploads')) ||
        !existsSync(assetPath)
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'model/gltf-binary',
        'Access-Control-Allow-Origin': '*',
      });
      createReadStream(assetPath).pipe(res);
      return;
    }

    if (pathname === '/' || pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(htmlContent);
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => resolveListen());
  });

  const address = server.address() as AddressInfo;
  return {
    server,
    port: address.port,
    getUploadedGlb: () => uploadedGlb,
  };
}

async function main() {
  const options = parseCli(process.argv.slice(2));
  if (!existsSync(options.sourceHtml)) {
    throw new Error(`Source HTML not found: ${options.sourceHtml}`);
  }

  const { server, port, getUploadedGlb } = await startLocalServer(
    options.sourceHtml,
    options.outGlb,
  );
  const browser = await chromium.launch({
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
    });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') pageErrors.push(msg.text());
    });

    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:${port}/`, {
      waitUntil: 'domcontentloaded',
      timeout: 120_000,
    });
    await page.waitForFunction(
      () =>
        Boolean(
          (window as unknown as { scada?: { machines?: Map<string, unknown> } })
            .scada?.machines?.size,
        ),
      { timeout: 120_000 },
    );
    const loadMs = Date.now() - t0;

    // Build named scene tree, export binary GLB, upload to local server
    const tExport = Date.now();
    const exporterUrl = '/__exporter.mjs';
    const exported = await page.evaluate(
      async ({ url, opts }) => {
        const mod = (await import(url)) as BrowserExporterModule;
        return mod.exportPlantToServer(opts);
      },
      {
        url: exporterUrl,
        opts: {
          lod: options.lod,
          includeWalls: options.includeWalls,
        },
      },
    );
    const exportMs = Date.now() - tExport;

    const glbBytes = getUploadedGlb();
    if (!glbBytes || glbBytes.byteLength !== exported.byteLength) {
      throw new Error(
        `GLB upload mismatch: expected ${exported.byteLength} bytes, got ${glbBytes?.byteLength ?? 0}`,
      );
    }

    await mkdir(dirname(options.outGlb), { recursive: true });
    await writeFile(options.outGlb, glbBytes);

    // Verify by reloading the saved GLB in headless Chromium with GLTFLoader
    const verify = await page.evaluate(
      async ({ url, exp }) => {
        const mod = (await import(url)) as BrowserExporterModule;
        return mod.verifyExportedGlb(exp);
      },
      { url: exporterUrl, exp: exported },
    );

    // Also verify compatibility with FineDesign's server-side modelPartTree
    const partTree = modelPartTree(
      'glb',
      glbBytes,
      'VCAST_Plant_A2410028_named.glb',
    );
    const partNames = collectPartNames(partTree);
    const missingInPartTree = Object.keys(exported.expectedMachines).filter(
      (id) => !partNames.includes(id),
    );

    // Write nodes manifest JSON (node name -> line, type, model, op, bbox center)
    const machinesManifest: Record<
      string,
      {
        line: string;
        type: string;
        model: string;
        op: string;
        center: [number, number, number];
        bbox: { min: [number, number, number]; max: [number, number, number] };
      }
    > = {};
    for (const [id, info] of Object.entries(exported.expectedMachines).sort(
      ([a], [b]) => a.localeCompare(b),
    )) {
      machinesManifest[id] = {
        line: info.line,
        type: info.type,
        model: info.model,
        op: info.op,
        center: info.center,
        bbox: { min: info.min, max: info.max },
      };
    }

    const robotsManifest: Record<
      string,
      {
        line: string;
        brand: string;
        center: [number, number, number];
        bbox: { min: [number, number, number]; max: [number, number, number] };
      }
    > = {};
    for (const [id, info] of Object.entries(exported.expectedRobots).sort(
      ([a], [b]) => a.localeCompare(b),
    )) {
      robotsManifest[id] = {
        line: info.line,
        brand: info.brand,
        center: info.center,
        bbox: { min: info.min, max: info.max },
      };
    }

    const nodesJson = {
      root: 'Plant',
      lod: exported.lod,
      machineCount: exported.machineCount,
      robotCount: exported.robotCount,
      groups: exported.groups,
      machines: machinesManifest,
      robots: robotsManifest,
    };
    await writeFile(
      options.outNodes,
      JSON.stringify(nodesJson, null, 2) + '\n',
    );

    const fileStats = await stat(options.outGlb);
    const report = {
      outGlb: options.outGlb,
      outNodes: options.outNodes,
      sizeBytes: fileStats.size,
      sizeMB: Math.round((fileStats.size / (1024 * 1024)) * 100) / 100,
      lod: exported.lod,
      timingMs: { load: loadMs, export: exportMs },
      verify,
      serverPartTree: {
        totalParts: partNames.length,
        missingMachines: missingInPartTree,
      },
      pageErrors,
    };

    console.log(JSON.stringify(report, null, 2));

    if (
      verify.unnamedCount > 0 ||
      verify.duplicateNames.length > 0 ||
      verify.missingMachines.length > 0 ||
      verify.missingRobots.length > 0 ||
      verify.machineBboxDiffs.length > 0 ||
      verify.sourcePosOutliers.length > 0 ||
      verify.robotBboxDiffs.length > 0 ||
      verify.foundMachines !== verify.expectedMachineCount ||
      missingInPartTree.length > 0
    ) {
      throw new Error('Verification failed — see report above');
    }
  } finally {
    await browser.close();
    await new Promise<void>((resolveClose) =>
      server.close(() => resolveClose()),
    );
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? (err.stack ?? err.message) : err);
  process.exitCode = 1;
});
