import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { sharp } from '../../common/utils/sharp';

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const FAVICON_FORMATS = new Set(['jpeg', 'png', 'webp', 'svg']);
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const FAVICON_SIZE = 256;

/** Favicon URL of a project as saved by `saveFavicon`. */
export function isProjectFaviconUrl(projectId: string, url: string) {
  const prefix = `/uploads/projects/${projectId}/`;
  return (
    url.startsWith(prefix) &&
    /^favicon-[0-9a-f-]{36}\.png$/i.test(url.slice(prefix.length))
  );
}

@Injectable()
export class ProjectImagesService {
  private readonly uploadRoot: string;

  constructor(config: ConfigService) {
    this.uploadRoot = resolve(
      __dirname,
      '../../..',
      config.get<string>('UPLOAD_DIR', 'uploads'),
    );
  }

  async save(projectId: string, input: Buffer): Promise<string> {
    if (input.byteLength > MAX_IMAGE_SIZE) {
      throw new BadRequestException('Image must not exceed 5 MB');
    }

    try {
      const image = sharp(input, {
        failOn: 'warning',
        limitInputPixels: 40_000_000,
      });
      const metadata = await image.metadata();
      if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
        throw new BadRequestException(
          'Only JPEG, PNG and WebP images are supported',
        );
      }

      const output = await image.rotate().webp({ quality: 82 }).toBuffer();
      const directory = join(this.uploadRoot, 'projects', projectId);
      const fileName = `${randomUUID()}.webp`;
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, fileName), output, { flag: 'wx' });
      return `/uploads/projects/${projectId}/${fileName}`;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('The uploaded file is not a valid image');
    }
  }

  /**
   * Runtime favicon: the image fitted into a transparent 256x256 PNG. Old
   * favicons are kept, since unbuilt releases may still copy them.
   */
  async saveFavicon(projectId: string, input: Buffer): Promise<string> {
    if (input.byteLength > MAX_IMAGE_SIZE) {
      throw new BadRequestException('Image must not exceed 5 MB');
    }
    try {
      const image = sharp(input, {
        failOn: 'warning',
        limitInputPixels: 40_000_000,
      });
      const metadata = await image.metadata();
      if (!metadata.format || !FAVICON_FORMATS.has(metadata.format)) {
        throw new BadRequestException(
          'Only PNG, JPEG, WebP and SVG images are supported',
        );
      }
      const output = await image
        .rotate()
        .resize(FAVICON_SIZE, FAVICON_SIZE, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();
      const directory = join(this.uploadRoot, 'projects', projectId);
      const fileName = `favicon-${randomUUID()}.png`;
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, fileName), output, { flag: 'wx' });
      return `/uploads/projects/${projectId}/${fileName}`;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('The uploaded file is not a valid image');
    }
  }

  async remove(thumbnailUrl: string | null, projectId: string): Promise<void> {
    const prefix = `/uploads/projects/${projectId}/`;
    if (!thumbnailUrl?.startsWith(prefix)) return;

    const fileName = basename(thumbnailUrl);
    if (!/^[0-9a-f-]{36}\.webp$/i.test(fileName)) return;

    try {
      await unlink(join(this.uploadRoot, 'projects', projectId, fileName));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}
