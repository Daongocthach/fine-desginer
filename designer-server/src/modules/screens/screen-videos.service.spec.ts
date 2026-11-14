import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MAX_VIDEO_SIZE,
  ScreenVideosService,
  videoFormatOf,
} from './screen-videos.service';

const SCREEN_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom', 'latin1'),
  Buffer.alloc(16),
]);
const WEBM = Buffer.concat([
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
  Buffer.alloc(16),
]);

describe('videoFormatOf', () => {
  it('detects MP4 and WebM from their first bytes', () => {
    expect(videoFormatOf(MP4)).toBe('mp4');
    expect(videoFormatOf(WEBM)).toBe('webm');
  });

  it('rejects other content, whatever its name', () => {
    expect(videoFormatOf(Buffer.from('<html><script></script></html>'))).toBe(
      undefined,
    );
    expect(videoFormatOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(
      undefined,
    );
    expect(videoFormatOf(Buffer.alloc(0))).toBe(undefined);
  });
});

describe('ScreenVideosService', () => {
  let root: string;
  let service: ScreenVideosService;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'screen-videos-'));
    service = new ScreenVideosService({
      get: () => root,
    } as unknown as ConfigService);
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it('stores an MP4 as uploaded under the screen and returns its URL', async () => {
    const { url } = await service.save(SCREEN_ID, MP4);
    expect(url).toMatch(
      new RegExp(`^/uploads/screens/${SCREEN_ID}/[0-9a-f-]{36}\\.mp4$`),
    );
    const stored = await readFile(join(root, url.slice('/uploads/'.length)));
    expect(stored.equals(MP4)).toBe(true);
  });

  it('keeps the WebM extension for WebM files', async () => {
    const { url } = await service.save(SCREEN_ID, WEBM);
    expect(url.endsWith('.webm')).toBe(true);
  });

  it('refuses a missing, oversized or non-video file', async () => {
    await expect(service.save(SCREEN_ID, undefined)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.save(SCREEN_ID, Buffer.from('not a video')),
    ).rejects.toThrow('Only MP4 and WebM videos are supported');
    const huge = Buffer.alloc(MAX_VIDEO_SIZE + 1);
    MP4.copy(huge);
    await expect(service.save(SCREEN_ID, huge)).rejects.toThrow(
      'Video must not exceed 50 MB',
    );
  });
});
