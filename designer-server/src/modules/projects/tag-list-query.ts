import { Prisma } from '@prisma/client';

/**
 * Tags of a project matching the tag list search: a case-insensitive match on
 * name, data type or connection name, optionally limited to one connection.
 * Shared by the tag manager pages and the runtime tag list table, so both list
 * (and the runtime whitelist accepts) exactly the same tags.
 */
export function tagListWhere(
  projectId: string,
  q?: string,
  datasourceId?: string,
): Prisma.TagWhereInput {
  const where: Prisma.TagWhereInput = { projectId };
  if (datasourceId) where.datasourceId = datasourceId;
  if (q) {
    const contains = { contains: q, mode: Prisma.QueryMode.insensitive };
    where.OR = [
      { name: contains },
      { dataType: contains },
      { datasource: { name: contains } },
    ];
  }
  return where;
}

/** Order of every tag list page: stable across pages. */
export const TAG_LIST_ORDER: Prisma.TagOrderByWithRelationInput[] = [
  { name: 'asc' },
  { id: 'asc' },
];
