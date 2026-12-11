import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { findScriptByName } from '../../../hmi-core';

export interface CodeAssetRef {
  id: string;
  kind: string;
  name: string;
  revision: number;
  source: string;
}

export interface NamedRef {
  id: string;
  name: string;
}

/** Strips accents, Vietnamese đ and non-alphanumeric separators for loose matching. */
function compactKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '')
    .toLowerCase();
}

function requireRef(ref: unknown, label: string): string {
  if (typeof ref !== 'string' || !ref.trim())
    throw new BadRequestException(`${label} không được để trống.`);
  return ref.trim();
}

/** Matches a project code asset by id or name (for SCRIPT, `fmt` also matches `fmt.js`). */
export function matchCodeAsset<
  T extends { id: string; kind?: string; name: string },
>(assets: readonly T[], ref: string, kind?: 'SCRIPT' | 'HTML'): T {
  const value = requireRef(ref, 'script');
  const pool = kind ? assets.filter((item) => item.kind === kind) : assets;
  const byId = pool.find((item) => item.id === value);
  if (byId) return byId;
  const exact = pool.find((item) => item.name === value);
  if (exact) return exact;
  if (kind !== 'HTML') {
    const byScriptName = findScriptByName(
      pool.filter((item) => !item.kind || item.kind === 'SCRIPT'),
      value,
    );
    if (byScriptName) return byScriptName;
  }
  const lower = value.toLowerCase();
  const ciMatches = pool.filter(
    (item) =>
      item.name.toLowerCase() === lower ||
      ((!item.kind || item.kind === 'SCRIPT') &&
        item.name.toLowerCase() === `${lower}.js`),
  );
  if (ciMatches.length === 1) return ciMatches[0];
  if (ciMatches.length > 1)
    throw new BadRequestException(
      `Có ${ciMatches.length} script khớp "${value}": ${ciMatches.map((item) => item.name).join(', ')}. Hãy truyền id.`,
    );
  throw new NotFoundException(
    `Không tìm thấy ${kind === 'SCRIPT' ? 'script' : 'code asset'} "${value}" trong dự án.`,
  );
}

/** Loads and resolves a project code asset by id or name. */
export async function resolveCodeAsset(
  prisma: PrismaService,
  projectId: string,
  ref: string,
  kind?: 'SCRIPT' | 'HTML',
): Promise<CodeAssetRef> {
  const assets = await prisma.projectCodeAsset.findMany({
    where: { projectId, ...(kind ? { kind } : {}) },
    select: { id: true, kind: true, name: true, revision: true, source: true },
    orderBy: { name: 'asc' },
  });
  return matchCodeAsset(assets, ref, kind);
}

/** Matches a tag or screen by UUID, exact name, or accent/case-insensitive compact name. */
export function matchNamedRef<T extends NamedRef>(
  items: readonly T[],
  ref: string,
  kindLabel: string,
): T {
  const value = requireRef(ref, kindLabel);
  const byId = items.find((item) => item.id === value);
  if (byId) return byId;
  const exact = items.filter((item) => item.name.trim() === value);
  if (exact.length === 1) return exact[0];
  const lower = value.toLowerCase();
  const ci = items.filter((item) => item.name.trim().toLowerCase() === lower);
  if (ci.length === 1) return ci[0];
  const key = compactKey(value);
  const loose = key
    ? items.filter((item) => compactKey(item.name) === key)
    : [];
  if (loose.length === 1) return loose[0];
  const ambiguous = ci.length > 1 ? ci : loose;
  if (ambiguous.length > 1)
    throw new BadRequestException(
      `Có ${ambiguous.length} ${kindLabel} khớp "${value}": ${ambiguous
        .slice(0, 10)
        .map((item) => item.name)
        .join(', ')}. Hãy dùng id.`,
    );
  const close = key
    ? items
        .filter((item) => compactKey(item.name).includes(key))
        .slice(0, 5)
        .map((item) => item.name)
    : [];
  throw new BadRequestException(
    `Không tìm thấy ${kindLabel} "${value}".${close.length ? ` Gần giống: ${close.join(', ')}.` : ''}`,
  );
}
