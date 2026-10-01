import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateProjectSymbolDto,
  UpdateProjectSymbolDto,
} from './dto/project-symbol.dto';

/** Most widgets one symbol may contain. */
export const MAX_SYMBOL_WIDGETS = 500;
/** Largest serialized definition accepted, in characters. */
export const MAX_SYMBOL_DEFINITION_LENGTH = 512_000;

/**
 * Validates the shape of a symbol definition: positive size and a non-empty
 * widget list of objects with a string type. Widget details are validated
 * again when the symbol is inserted and the screen design is saved.
 */
export function validateSymbolDefinition(
  definition: Record<string, unknown>,
): Prisma.InputJsonObject {
  const { width, height, widgets } = definition;
  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !(width > 0) ||
    !(height > 0) ||
    width > 100_000 ||
    height > 100_000
  )
    throw new BadRequestException(
      'definition.width and definition.height must be positive numbers',
    );
  if (!Array.isArray(widgets) || widgets.length === 0)
    throw new BadRequestException(
      'definition.widgets must contain at least one widget',
    );
  if (widgets.length > MAX_SYMBOL_WIDGETS)
    throw new BadRequestException(
      `A symbol can contain at most ${MAX_SYMBOL_WIDGETS} widgets`,
    );
  for (const widget of widgets) {
    if (
      !widget ||
      typeof widget !== 'object' ||
      typeof (widget as { type?: unknown }).type !== 'string'
    )
      throw new BadRequestException(
        'Every symbol widget must be an object with a string type',
      );
  }
  if (JSON.stringify(definition).length > MAX_SYMBOL_DEFINITION_LENGTH)
    throw new BadRequestException('Symbol definition is too large');
  return definition as Prisma.InputJsonObject;
}

const optionalText = (value?: string) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

@Injectable()
export class ProjectSymbolsService {
  constructor(private readonly prisma: PrismaService) {}

  list(projectId: string) {
    return this.prisma.projectSymbol.findMany({
      where: { projectId },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async create(projectId: string, dto: CreateProjectSymbolDto) {
    const definition = validateSymbolDefinition(dto.definition);
    try {
      return await this.prisma.projectSymbol.create({
        data: {
          projectId,
          name: dto.name.trim(),
          category: optionalText(dto.category),
          description: optionalText(dto.description),
          definition,
        },
      });
    } catch (error) {
      this.rethrow(error);
    }
  }

  async update(projectId: string, id: string, dto: UpdateProjectSymbolDto) {
    const definition = validateSymbolDefinition(dto.definition);
    const current = await this.prisma.projectSymbol.findFirst({
      where: { id, projectId },
      select: { id: true },
    });
    if (!current) throw new NotFoundException('Symbol not found');
    try {
      const result = await this.prisma.projectSymbol.updateMany({
        where: { id, projectId, revision: dto.revision },
        data: {
          name: dto.name.trim(),
          category: optionalText(dto.category),
          description: optionalText(dto.description),
          definition,
          revision: { increment: 1 },
        },
      });
      if (!result.count)
        throw new ConflictException(
          'Symbol was changed by another editor. Reload before saving.',
        );
      return this.prisma.projectSymbol.findUniqueOrThrow({ where: { id } });
    } catch (error) {
      this.rethrow(error);
    }
  }

  async remove(projectId: string, id: string) {
    const result = await this.prisma.projectSymbol.deleteMany({
      where: { id, projectId },
    });
    if (!result.count) throw new NotFoundException('Symbol not found');
    return { id };
  }

  private rethrow(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    )
      throw new ConflictException('Symbol name already exists in this project');
    throw error;
  }
}
