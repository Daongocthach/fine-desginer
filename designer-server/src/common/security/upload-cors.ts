import type { Response } from 'express';
import { sep } from 'node:path';

const PROJECT_ASSET = new RegExp(
  `${escape(sep)}projects${escape(sep)}[^${escape(sep)}]+${escape(sep)}assets${escape(sep)}[^${escape(sep)}]+$`,
);

function escape(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
}

/**
 * Project assets (images, 3D models) may be read cross-origin: HTML widgets run
 * in a sandboxed frame with an opaque origin, so a three.js scene there loads a
 * project model through CORS. The files are already public by URL.
 */
export function setUploadHeaders(res: Response, path: string): void {
  if (PROJECT_ASSET.test(path)) res.setHeader('Access-Control-Allow-Origin', '*');
}
