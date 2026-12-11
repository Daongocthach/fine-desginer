export interface UpdateArtifact {
  filename: string;
  url: string;
  sha256?: string;
  size?: number;
}

export interface UpdateManifest {
  latest: string;
  releasedAt?: string;
  notes?: string;
  downloads: Record<string, UpdateArtifact>;
}

/**
 * Compares two semantic version strings (e.g. "1.2.3", "v1.2.10").
 * Returns > 0 if `a > b`, < 0 if `a < b`, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const parse = (raw: string) => {
    const cleaned = raw.trim().replace(/^v/i, '').split('-')[0] ?? '';
    return cleaned
      .split('.')
      .map((part) => Number.parseInt(part, 10))
      .map((n) => (Number.isFinite(n) ? n : 0));
  };

  const partsA = parse(a);
  const partsB = parse(b);
  const maxLen = Math.max(partsA.length, partsB.length, 3);

  for (let i = 0; i < maxLen; i += 1) {
    const diff = (partsA[i] ?? 0) - (partsB[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function getHostPlatformKey(
  platform: string = process.platform,
  arch: string = process.arch,
): string {
  return `${platform}-${arch}`;
}

export function resolveArtifactUrl(
  rawUrl: string,
  manifestUrl: string,
): string {
  try {
    return new URL(rawUrl, manifestUrl).toString();
  } catch {
    return rawUrl;
  }
}

export function parseUpdateManifest(
  raw: unknown,
  manifestUrl: string,
): UpdateManifest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Manifest cập nhật không hợp lệ.');
  }

  const record = raw as Record<string, unknown>;
  const latest =
    typeof record.latest === 'string'
      ? record.latest.trim()
      : typeof record.version === 'string'
        ? record.version.trim()
        : '';

  if (!latest) {
    throw new Error('Manifest cập nhật thiếu trường "latest".');
  }

  const downloads: Record<string, UpdateArtifact> = {};
  const rawDownloads = record.downloads;
  if (rawDownloads && typeof rawDownloads === 'object') {
    for (const [key, value] of Object.entries(
      rawDownloads as Record<string, unknown>,
    )) {
      if (!value || typeof value !== 'object') continue;
      const item = value as Record<string, unknown>;
      const urlRaw = typeof item.url === 'string' ? item.url.trim() : '';
      if (!urlRaw) continue;
      const resolvedUrl = resolveArtifactUrl(urlRaw, manifestUrl);
      const filename =
        typeof item.filename === 'string' && item.filename.trim()
          ? item.filename.trim()
          : resolvedUrl.split('/').pop() || key;

      downloads[key] = {
        filename,
        url: resolvedUrl,
        sha256:
          typeof item.sha256 === 'string' && item.sha256.trim()
            ? item.sha256.trim()
            : undefined,
        size:
          typeof item.size === 'number' && Number.isFinite(item.size)
            ? item.size
            : undefined,
      };
    }
  }

  return {
    latest,
    releasedAt:
      typeof record.releasedAt === 'string' && record.releasedAt.trim()
        ? record.releasedAt.trim()
        : undefined,
    notes:
      typeof record.notes === 'string' && record.notes.trim()
        ? record.notes.trim()
        : undefined,
    downloads,
  };
}
