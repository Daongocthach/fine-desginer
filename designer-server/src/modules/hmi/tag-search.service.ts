import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

const TAG_SELECT = {
  id: true,
  name: true,
  address: true,
  dataType: true,
  access: true,
  unit: true,
  datasourceId: true,
} as const;

/** Paginated tag search for pickers and the agent (projects can have 10k+ tags). */
@Injectable()
export class TagSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    projectId: string,
    query: { search?: string; page?: number; pageSize?: number },
  ) {
    const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 50));
    const page = Math.max(1, query.page ?? 1);
    const terms = (query.search ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 5);
    const where: Prisma.TagWhereInput = {
      projectId,
      AND: terms.map((term) => ({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { address: { contains: term, mode: 'insensitive' } },
          { unit: { contains: term, mode: 'insensitive' } },
        ],
      })),
    };
    const [total, items] = await Promise.all([
      this.prisma.tag.count({ where }),
      this.prisma.tag.findMany({
        where,
        select: TAG_SELECT,
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { total, page, pageSize, items };
  }

  async inspect(projectId: string, ids: string[]) {
    if (!ids.length) return [];
    return this.prisma.tag.findMany({
      where: { projectId, id: { in: ids.slice(0, 50) } },
      select: { ...TAG_SELECT, config: true },
    });
  }
}
