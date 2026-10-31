import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const MAX_INLINE_HTML_LENGTH = 100_000;
export const MAX_INLINE_HTML_NAME_LENGTH = 150;
export const MAX_HTML_TAG_REFS = 200;
export const MAX_HTML_TAG_NAME_LENGTH = 300;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function validateWidgetCode(
  db: Pick<Prisma.TransactionClient, 'projectCodeAsset'>,
  projectId: string,
  config: Record<string, unknown>,
) {
  for (const [field, kind] of [
    ['htmlAssetId', 'HTML'],
    ['scriptAssetId', 'SCRIPT'],
  ]) {
    const id = config[field];
    if (id === undefined || id === null || id === '') continue;
    if (
      typeof id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      throw new BadRequestException(`Invalid ${field}`);
    const asset = await db.projectCodeAsset.findFirst({
      where: { id, projectId, kind },
    });
    if (!asset)
      throw new BadRequestException(
        `${field} must reference ${kind} code in the same project`,
      );
  }
  // Inline HTML written on the widget; same limits as a project code asset.
  if (
    config.htmlSource !== undefined &&
    config.htmlSource !== null &&
    (typeof config.htmlSource !== 'string' ||
      config.htmlSource.length > MAX_INLINE_HTML_LENGTH)
  )
    throw new BadRequestException(
      `htmlSource must be a string of at most ${MAX_INLINE_HTML_LENGTH} characters`,
    );
  if (
    config.htmlFileName !== undefined &&
    config.htmlFileName !== null &&
    (typeof config.htmlFileName !== 'string' ||
      config.htmlFileName.length > MAX_INLINE_HTML_NAME_LENGTH)
  )
    throw new BadRequestException(
      `htmlFileName must be a string of at most ${MAX_INLINE_HTML_NAME_LENGTH} characters`,
    );
  if (
    config.scriptEvent !== undefined &&
    !['onLoad', 'onClick', 'onChange'].includes(String(config.scriptEvent))
  )
    throw new BadRequestException('Unsupported script event');
  if (
    config.scriptFunction !== undefined &&
    config.scriptFunction !== '' &&
    (typeof config.scriptFunction !== 'string' ||
      !/^[A-Za-z_$][\w$]{0,99}$/.test(config.scriptFunction))
  )
    throw new BadRequestException('Invalid script function name');
  // Tags the inline HTML names, resolved by the designer (see hmi-core `htmlTagReferences`).
  if (config.htmlTagRefs !== undefined && config.htmlTagRefs !== null) {
    const refs = config.htmlTagRefs;
    if (!Array.isArray(refs) || refs.length > MAX_HTML_TAG_REFS)
      throw new BadRequestException(
        `htmlTagRefs must be an array of at most ${MAX_HTML_TAG_REFS} items`,
      );
    for (const ref of refs as unknown[]) {
      const item = (ref ?? {}) as Record<string, unknown>;
      const valid =
        typeof ref === 'object' &&
        ref !== null &&
        typeof item.name === 'string' &&
        item.name.length > 0 &&
        item.name.length <= MAX_HTML_TAG_NAME_LENGTH &&
        typeof item.tagId === 'string' &&
        UUID_RE.test(item.tagId) &&
        (item.write === undefined || item.write === true) &&
        Object.keys(item).every((key) =>
          ['name', 'tagId', 'write'].includes(key),
        );
      if (!valid)
        throw new BadRequestException(
          'htmlTagRefs items must be { name, tagId, write? }',
        );
    }
  }
}
