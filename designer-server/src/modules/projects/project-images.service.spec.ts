import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sharp } from '../../common/utils/sharp';
import {
  isProjectFaviconUrl,
  ProjectImagesService,
} from './project-images.service';

describe('ProjectImagesService', () => {
  let uploadDirectory: string;
  let service: ProjectImagesService;

  beforeEach(async () => {
    uploadDirectory = await mkdtemp(join(tmpdir(), 'fine-project-images-'));
    const config = {
      get: jest.fn().mockReturnValue(uploadDirectory),
    } as unknown as ConfigService;
    service = new ProjectImagesService(config);
  });

  afterEach(async () => {
    await rm(uploadDirectory, { recursive: true, force: true });
  });

  it('fits a favicon into a transparent 256x256 PNG', async () => {
    const input = await sharp({
      create: { width: 64, height: 32, channels: 3, background: '#2563eb' },
    })
      .jpeg()
      .toBuffer();

    const url = await service.saveFavicon(
      '10000000-0000-4000-8000-000000000001',
      input,
    );
    const metadata = await sharp(
      await readFile(join(uploadDirectory, url.replace('/uploads/', ''))),
    ).metadata();

    expect(
      isProjectFaviconUrl('10000000-0000-4000-8000-000000000001', url),
    ).toBe(true);
    expect(isProjectFaviconUrl('other', url)).toBe(false);
    expect(metadata).toMatchObject({
      format: 'png',
      width: 256,
      height: 256,
      hasAlpha: true,
    });
  });

  it('converts a valid image to a managed WebP file', async () => {
    const input = await sharp({
      create: {
        width: 32,
        height: 24,
        channels: 3,
        background: '#2563eb',
      },
    })
      .png()
      .toBuffer();

    const url = await service.save('project-id', input);
    const output = await readFile(
      join(uploadDirectory, url.replace('/uploads/', '')),
    );
    const metadata = await sharp(output).metadata();

    expect(url).toMatch(
      /^\/uploads\/projects\/project-id\/[0-9a-f-]{36}\.webp$/,
    );
    expect(metadata.format).toBe('webp');
    expect(metadata.width).toBe(32);
    expect(metadata.height).toBe(24);
  });

  it('rejects data that is not a supported image', async () => {
    await expect(
      service.save('project-id', Buffer.from('not-an-image')),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects images larger than 5 MB', async () => {
    await expect(
      service.save('project-id', Buffer.alloc(5 * 1024 * 1024 + 1)),
    ).rejects.toThrow('Image must not exceed 5 MB');
  });
});
