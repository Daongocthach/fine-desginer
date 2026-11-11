import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import {
  INTERNAL_TYPE,
  variableNameKey,
  variableValueKey,
} from '../internal/internal-variable';
import { InternalVariableStore } from '../internal/internal-variable-store.service';

/**
 * Reads the text value of a project's internal variable (the bearer token).
 * Kept apart from TagWriteService so the tag drivers can use it without a
 * dependency cycle.
 */
@Injectable()
export class HttpApiTokenReader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly variables: InternalVariableStore,
  ) {}

  /** The value, or null when the variable is missing, blank or not text. */
  async read(projectId: string, name: string): Promise<string | null> {
    const tag = await this.prisma.tag.findFirst({
      where: {
        projectId,
        externalId: variableNameKey(name),
        datasource: { type: INTERNAL_TYPE },
      },
      select: { id: true, datasourceId: true },
    });
    if (!tag) return null;
    const key = variableValueKey(tag.id);
    const stored = await this.variables.read(tag.datasourceId, [key]);
    const value = stored.get(key)?.value;
    return typeof value === 'string' && value.trim() !== '' ? value : null;
  }
}
