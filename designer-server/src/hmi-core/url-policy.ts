/**
 * URL policy for templates, CSS and image props.
 *
 * Allowed:
 * - `asset:<uuid>`: an asset of the project, resolved by the renderer.
 * - `/uploads/...`: files served by this application (relative, same origin).
 * - `#fragment`: in-document references (SVG gradients, clip paths, …).
 * - `data:image/(png|jpeg|webp|gif);base64,...`: inline raster images. SVG
 *   data URLs are refused because SVG can carry script.
 * Everything else (http(s), protocol-relative, javascript:, vbscript:, other
 * data: types, relative paths outside /uploads) is rejected.
 */

export type UrlKind = 'asset' | 'upload' | 'fragment' | 'data-image';

const ASSET_RE =
  /^asset:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const UPLOAD_RE = /^\/uploads\/[A-Za-z0-9._\-/]+$/;
const FRAGMENT_RE = /^#[A-Za-z][A-Za-z0-9_\-:.]{0,99}$/;
const DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
export const MAX_DATA_URL_LENGTH = 200_000;

export interface UrlCheck {
  ok: boolean;
  kind?: UrlKind;
  assetId?: string;
  reason?: string;
}

export function checkUrl(
  raw: string,
  allowed: readonly UrlKind[] = ['asset', 'upload', 'fragment', 'data-image'],
): UrlCheck {
  const value = raw.trim();
  // Control characters and whitespace inside URLs are a classic filter bypass.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\s\\]/.test(value))
    return {
      ok: false,
      reason: 'URL contains control or whitespace characters',
    };
  const asset = ASSET_RE.exec(value);
  if (asset) {
    return allowed.includes('asset')
      ? { ok: true, kind: 'asset', assetId: asset[1].toLowerCase() }
      : denied('asset');
  }
  if (UPLOAD_RE.test(value) && !value.includes('..') && !value.includes('//')) {
    return allowed.includes('upload')
      ? { ok: true, kind: 'upload' }
      : denied('upload');
  }
  if (FRAGMENT_RE.test(value))
    return allowed.includes('fragment')
      ? { ok: true, kind: 'fragment' }
      : denied('fragment');
  if (value.length <= MAX_DATA_URL_LENGTH && DATA_IMAGE_RE.test(value))
    return allowed.includes('data-image')
      ? { ok: true, kind: 'data-image' }
      : denied('data-image');
  return {
    ok: false,
    reason:
      'URL is outside the asset policy (use asset:, /uploads/, #id or an inline raster image)',
  };
}

function denied(kind: UrlKind): UrlCheck {
  return { ok: false, reason: `URL kind "${kind}" is not allowed here` };
}

/** Resolves an allowed URL for rendering; returns undefined when not allowed. */
export function resolveUrl(
  raw: unknown,
  assetUrls: Readonly<Record<string, string>> = {},
): string | undefined {
  if (typeof raw !== 'string' || raw === '') return undefined;
  const check = checkUrl(raw);
  if (!check.ok) return undefined;
  if (check.kind === 'asset') {
    const url = check.assetId ? assetUrls[check.assetId] : undefined;
    return url && checkUrl(url, ['upload']).ok ? url : undefined;
  }
  return raw.trim();
}
