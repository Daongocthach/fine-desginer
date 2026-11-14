import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/** Largest video a VIDEO widget may upload (below the 100 MB body cap of common proxies). */
export const MAX_VIDEO_SIZE = 50 * 1024 * 1024;

export type VideoFormat = 'mp4' | 'webm';

/**
 * Container format of a video from its first bytes (never from the file name or
 * the client's MIME type): MP4-family files carry an `ftyp` box at offset 4,
 * WebM/Matroska files start with the EBML magic `1A 45 DF A3`.
 */
export function videoFormatOf(input: Buffer): VideoFormat | undefined {
  if (input.length >= 12 && input.toString('latin1', 4, 8) === 'ftyp')
    return 'mp4';
  if (
    input.length >= 4 &&
    input[0] === 0x1a &&
    input[1] === 0x45 &&
    input[2] === 0xdf &&
    input[3] === 0xa3
  )
    return 'webm';
  return undefined;
}

/**
 * Videos of VIDEO widgets, stored next to the screen's images. The file is kept
 * as uploaded (no transcoding); only MP4 and WebM containers are accepted.
 */
@Injectable()
export class ScreenVideosService {
  private readonly uploadRoot: string;

  constructor(config: ConfigService) {
    this.uploadRoot = resolve(
      __dirname,
      '../../..',
      config.get<string>('UPLOAD_DIR', 'uploads'),
    );
  }

  async save(screenId: string, input?: Buffer) {
    if (!input?.length) throw new BadRequestException('Video is required');
    if (input.byteLength > MAX_VIDEO_SIZE)
      throw new BadRequestException('Video must not exceed 50 MB');
    const format = videoFormatOf(input);
    if (!format)
      throw new BadRequestException('Only MP4 and WebM videos are supported');
    const directory = join(this.uploadRoot, 'screens', screenId);
    const fileName = `${randomUUID()}.${format}`;
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, fileName), input, { flag: 'wx' });
    return { url: `/uploads/screens/${screenId}/${fileName}` };
  }
}
