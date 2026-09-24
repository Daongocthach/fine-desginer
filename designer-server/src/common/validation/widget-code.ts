import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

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
}
