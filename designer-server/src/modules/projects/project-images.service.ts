import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { sharp } from '../../common/utils/sharp';

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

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

      const output = await image
        .rotate()
        .webp({ quality: 82 })
        .toBuffer();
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
