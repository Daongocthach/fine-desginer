/**
 * Import a 3D model (GLB/STL/OBJ/STEP/IGES/BREP) into a project from the CLI,
 * for agents and scripts working without the Designer UI.
 *
 *   npm run model:import -- <projectId> <file.glb> [--name "Tên hiển thị.glb"] [--quality low|medium|high] [--dry-run]
 *
 * Writes go through ModelAssetsService.store, identical to uploading via the UI:
 * validates (and converts CAD/STL/OBJ when needed), writes the GLB under
 * uploads/projects/<projectId>/assets/, creates the project_assets row and
 * writes <assetId>.parts.json next to the file.
 *
 * --dry-run validates the file and counts parts without touching the database
 * or writing any file.
 */
import type { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { config as loadEnv } from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import type { PrismaService } from '../src/database/prisma.service';
import { ModelAssetsService } from '../src/modules/hmi/model-assets.service';
import type { CadQuality } from '../src/modules/hmi/model-conversion';
import {
  cadFormatOf,
  isValidCadFile,
  isValidMeshFile,
  meshFormatOf,
} from '../src/modules/hmi/model-files';
import { modelPartTree, type ModelPart } from '../src/modules/hmi/model-parts';

loadEnv({ path: resolve(__dirname, '../.env') });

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
    } else {
      flags.set(arg.slice(2), true);
    }
  }
  return { positional, flags };
}

function flag(options: Options, name: string): string | undefined {
  const value = options.flags.get(name);
  return typeof value === 'string' ? value : undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_QUALITIES: readonly CadQuality[] = ['low', 'medium', 'high'];

function createConfigStub(): ConfigService {
  return {
    get<T = string>(key: string, defaultValue?: T): T | undefined {
      const value = process.env[key];
      return (value !== undefined ? value : defaultValue) as T | undefined;
    },
  } as unknown as ConfigService;
}

function summarizeParts(
  parts: ModelPart[],
  sampleLimit = 20,
): { partCount: number; meshCount: number; sampleParts: string[] } {
  let partCount = 0;
  let meshCount = 0;
  const sampleParts: string[] = [];
  const queue: ModelPart[] = [...parts];

  while (queue.length > 0) {
    const node = queue.shift()!;
    partCount++;
    if (node.isMesh) meshCount++;
    if (sampleParts.length < sampleLimit) sampleParts.push(node.name);
    for (const child of node.children) queue.push(child);
  }

  return { partCount, meshCount, sampleParts };
}

function resolveOriginalName(filePath: string, customName?: string): string {
  const base = basename(filePath);
  if (!customName) return base;
  const trimmed = customName.trim();
  if (!trimmed) return base;
  if (cadFormatOf(trimmed) || meshFormatOf(trimmed)) return trimmed;
  const fileExt = extname(base);
  return fileExt ? `${trimmed}${fileExt}` : trimmed;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [projectId, fileArg] = options.positional;
  if (!projectId || !fileArg) {
    throw new Error(
      'Usage: npm run model:import -- <projectId> <file.glb> [--name "Tên hiển thị.glb"] [--quality low|medium|high] [--dry-run]',
    );
  }
  if (!UUID.test(projectId)) {
    throw new Error(`Invalid projectId (expected UUID): ${projectId}`);
  }

  const qualityRaw = (flag(options, 'quality') ?? 'medium') as CadQuality;
  if (!VALID_QUALITIES.includes(qualityRaw)) {
    throw new Error(
      `Invalid --quality "${qualityRaw}" (expected low | medium | high)`,
    );
  }

  const filePath = resolve(fileArg);
  if (!existsSync(filePath)) {
    throw new Error(`Model file not found: ${filePath}`);
  }
  const bytes = readFileSync(filePath);
  if (!bytes.byteLength) {
    throw new Error(`Model file is empty: ${filePath}`);
  }

  const originalName = resolveOriginalName(filePath, flag(options, 'name'));
  const mesh = meshFormatOf(originalName);
  const cad = cadFormatOf(originalName);
  if (!mesh && !cad) {
    throw new Error(
      'Supported 3D formats: GLB, STL, OBJ, STEP/STP, IGES/IGS, BREP',
    );
  }

  if (mesh && !isValidMeshFile(mesh, bytes)) {
    throw new Error(`The file is not a valid ${mesh.toUpperCase()} model`);
  }
  if (cad && !isValidCadFile(cad, bytes)) {
    throw new Error(`The file is not a valid ${cad.toUpperCase()} file`);
  }

  const displayName =
    originalName.replace(/[^\p{L}\p{N}._ -]/gu, '').slice(0, 200) || 'model';

  if (options.flags.has('dry-run')) {
    const summary = mesh
      ? summarizeParts(modelPartTree(mesh, bytes, displayName))
      : { partCount: null, meshCount: null, sampleParts: [] as string[] };
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          assetId: null,
          url: null,
          projectId,
          name: displayName,
          format: mesh ?? cad,
          sizeBytes: bytes.byteLength,
          partCount: summary.partCount,
          meshCount: summary.meshCount,
          sampleParts: summary.sampleParts,
        },
        null,
        2,
      ),
    );
    return;
  }

  const prisma = new PrismaClient();
  const prismaService = prisma as unknown as PrismaService;
  const modelAssets = new ModelAssetsService(prismaService, createConfigStub());

  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) {
      throw new Error(`Project not found: ${projectId}`);
    }

    const asset = await modelAssets.store(
      projectId,
      originalName,
      bytes,
      qualityRaw,
      undefined,
    );
    const partsResult = await modelAssets.parts(projectId, asset.id);
    const summary = summarizeParts(partsResult?.parts ?? []);

    console.log(
      JSON.stringify(
        {
          dryRun: false,
          assetId: asset.id,
          ref: asset.ref,
          projectId: asset.projectId,
          name: asset.name,
          url: asset.url,
          sizeBytes: asset.size,
          converted: asset.converted,
          partCount: summary.partCount,
          meshCount: summary.meshCount,
          sampleParts: summary.sampleParts,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const response = (error as { response?: unknown })?.response;
  console.error(
    response
      ? JSON.stringify(response, null, 2)
      : error instanceof Error
        ? error.message
        : error,
  );
  process.exitCode = 1;
});
