import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  INTERNAL_DATASOURCE_EXTERNAL_ID,
  INTERNAL_DATASOURCE_NAME,
  INTERNAL_TYPE,
  variableNameKey,
  variableValueKey,
} from '../datasources/internal/internal-variable';
import { InternalVariableStore } from '../datasources/internal/internal-variable-store.service';
import { TagMetadataCache } from '../datasources/tag-metadata-cache.service';
import { TagValueStore } from '../datasources/tag-value-store.service';
import { CreateVariableDto, UpdateVariableDto } from './dto/variable.dto';
import {
  deleteTagWithBindings,
  type TagBindingCleanup,
} from './tag-binding-cleanup';

const VARIABLE_SELECT = {
  id: true,
  projectId: true,
  datasourceId: true,
  name: true,
  dataType: true,
  access: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TagSelect;

export type VariableResponse = Prisma.TagGetPayload<{
  select: typeof VARIABLE_SELECT;
}>;

/**
 * Internal variables of a project: tags of the project's INTERNAL datasource,
 * which is created with the first variable. A variable has a name (unique per
 * project, case-insensitive) and a data type; its value starts as null and is
 * written by scripts or write actions. Bindings use it like any tag.
 */
@Injectable()
export class VariablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tagMetadata: TagMetadataCache,
    @Optional() private readonly values?: InternalVariableStore,
    @Optional() private readonly store?: TagValueStore,
  ) {}

  list(projectId: string): Promise<VariableResponse[]> {
    return this.prisma.tag.findMany({
      where: { projectId, datasource: { type: INTERNAL_TYPE } },
      select: VARIABLE_SELECT,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async create(
    projectId: string,
    dto: CreateVariableDto,
  ): Promise<VariableResponse> {
    const datasourceId = await this.ensureDatasource(projectId);
    try {
      const variable = await this.prisma.tag.create({
        data: {
          projectId,
          datasourceId,
          externalId: variableNameKey(dto.name),
          name: dto.name,
          address: dto.name,
          dataType: dto.dataType,
          access: 'READ_WRITE',
          config: {},
        },
        select: VARIABLE_SELECT,
      });
      this.tagMetadata.invalidate(projectId);
      return variable;
    } catch (error) {
      throw duplicateName(error, dto.name);
    }
  }

  async update(
    projectId: string,
    id: string,
    dto: UpdateVariableDto,
  ): Promise<VariableResponse> {
    const current = await this.find(projectId, id);
    const typeChanged =
      dto.dataType !== undefined && dto.dataType !== current.dataType;
    let variable: VariableResponse;
    try {
      variable = await this.prisma.tag.update({
        where: { id },
        data: {
          ...(dto.name !== undefined
            ? {
                name: dto.name,
                address: dto.name,
                externalId: variableNameKey(dto.name),
              }
            : {}),
          ...(typeChanged ? { dataType: dto.dataType } : {}),
        },
        select: VARIABLE_SELECT,
      });
    } catch (error) {
      throw duplicateName(error, dto.name ?? current.name);
    }
    // A value of the old type does not fit the new one.
    if (typeChanged) await this.reset(variable);
    this.tagMetadata.invalidate(projectId);
    return variable;
  }

  async remove(
    projectId: string,
    id: string,
  ): Promise<VariableResponse & { cleanup: TagBindingCleanup }> {
    const current = await this.find(projectId, id);
    const { cleanup } = await deleteTagWithBindings(this.prisma, id, (tx) =>
      tx.tag.delete({ where: { id } }),
    );
    await this.values?.remove(current.datasourceId, [variableValueKey(id)]);
    this.tagMetadata.invalidate(projectId);
    return { ...current, cleanup };
  }

  private async reset(variable: VariableResponse): Promise<void> {
    const key = variableValueKey(variable.id);
    await this.values?.remove(variable.datasourceId, [key]);
    const now = Date.now();
    await this.store?.write(
      variable.datasourceId,
      new Map([
        [
          key,
          {
            value: null,
            quality: 'Good',
            timestamp: new Date(now).toISOString(),
            readAt: now,
          },
        ],
      ]),
    );
  }

  private async find(projectId: string, id: string) {
    const variable = await this.prisma.tag.findFirst({
      where: { id, projectId, datasource: { type: INTERNAL_TYPE } },
      select: VARIABLE_SELECT,
    });
    if (!variable) throw new NotFoundException('Variable not found');
    return variable;
  }

  /** The project's INTERNAL datasource, created on first use. */
  private async ensureDatasource(projectId: string): Promise<string> {
    const existing = await this.prisma.datasource.findFirst({
      where: { projectId, type: INTERNAL_TYPE },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    if (existing) return existing.id;
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return this.prisma.$transaction(async (tx) => {
      // Two first variables created at once must share one datasource.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`internal-variables:${projectId}`}))`;
      const again = await tx.datasource.findFirst({
        where: { projectId, type: INTERNAL_TYPE },
        select: { id: true },
      });
      if (again) return again.id;
      const created = await tx.datasource.create({
        data: {
          projectId,
          type: INTERNAL_TYPE,
          name: INTERNAL_DATASOURCE_NAME,
          externalId: INTERNAL_DATASOURCE_EXTERNAL_ID,
          config: {},
        },
        select: { id: true },
      });
      return created.id;
    });
  }
}

function duplicateName(error: unknown, name: string): unknown {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  )
    return new ConflictException({
      message: `A variable named ${name} already exists`,
      code: 'VARIABLE_NAME_DUPLICATE',
    });
  return error;
}
