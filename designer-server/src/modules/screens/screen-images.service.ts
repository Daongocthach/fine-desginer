import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { sharp } from '../../common/utils/sharp';

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

@Injectable()
export class ScreenImagesService {
  private readonly uploadRoot: string;

  constructor(config: ConfigService) {
    this.uploadRoot = resolve(
      __dirname,
      '../../..',
      config.get<string>('UPLOAD_DIR', 'uploads'),
    );
  }

  async save(screenId: string, input?: Buffer) {
    if (!input?.length) throw new BadRequestException('Image is required');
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

      const output = await image.rotate().webp({ quality: 86 }).toBuffer();
      const directory = join(this.uploadRoot, 'screens', screenId);
      const fileName = `${randomUUID()}.webp`;
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, fileName), output, { flag: 'wx' });
      return { url: `/uploads/screens/${screenId}/${fileName}` };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('The uploaded file is not a valid image');
    }
  }
}
