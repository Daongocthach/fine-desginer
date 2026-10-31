import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { sharp } from '../../common/utils/sharp';
import { PrismaService } from '../../database/prisma.service';

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

/**
 * Project assets referenced from documents and templates as `asset:<id>`.
 * Images are re-encoded (WebP) so uploads never carry active content.
 */
@Injectable()
export class AssetsService {
  private readonly uploadRoot: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.uploadRoot = resolve(
      __dirname,
      '../../..',
      config.get<string>('UPLOAD_DIR', 'uploads'),
    );
  }

  async upload(
    projectId: string,
    file: Express.Multer.File | undefined,
    userId: string,
  ) {
    const input = file?.buffer;
    if (!input?.length) throw new BadRequestException('Image is required');
    if (input.byteLength > MAX_IMAGE_SIZE)
      throw new BadRequestException('Image must not exceed 5 MB');
    let output: Buffer;
    let width: number | undefined;
    let height: number | undefined;
    try {
      const image = sharp(input, {
        failOn: 'warning',
        limitInputPixels: 40_000_000,
      });
      const metadata = await image.metadata();
      if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format))
        throw new BadRequestException(
          'Only JPEG, PNG and WebP images are supported',
        );
      const result = await image
        .rotate()
        .webp({ quality: 86 })
        .toBuffer({ resolveWithObject: true });
      output = result.data;
      width = result.info.width;
      height = result.info.height;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('The uploaded file is not a valid image');
    }
    const id = randomUUID();
    const directory = join(this.uploadRoot, 'projects', projectId, 'assets');
    const fileName = `${id}.webp`;
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, fileName), output, { flag: 'wx' });
    const url = `/uploads/projects/${projectId}/assets/${fileName}`;
    const name =
      (file?.originalname ?? 'image')
        .replace(/[^\p{L}\p{N}._ -]/gu, '')
        .slice(0, 200) || 'image';
    try {
      return await this.prisma.projectAsset.create({
        data: {
          id,
          projectId,
          name,
          kind: 'IMAGE',
          url,
          mimeType: 'image/webp',
          size: output.byteLength,
          width,
          height,
          createdById: userId,
        },
      });
    } catch (error) {
      await unlink(join(directory, fileName)).catch(() => undefined);
      throw error;
    }
  }

  async search(
    projectId: string,
    query: { search?: string; page?: number; pageSize?: number; kind?: string },
  ) {
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 30));
    const page = Math.max(1, query.page ?? 1);
    const where = {
      projectId,
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' as const } }
        : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.projectAsset.count({ where }),
      this.prisma.projectAsset.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      total,
      page,
      pageSize,
      items: items.map((item) => ({ ...item, ref: `asset:${item.id}` })),
    };
  }

  async urls(
    projectId: string,
    ids: string[],
  ): Promise<Record<string, string>> {
    if (!ids.length) return {};
    const rows = await this.prisma.projectAsset.findMany({
      where: { projectId, id: { in: ids } },
      select: { id: true, url: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row.url]));
  }
}
