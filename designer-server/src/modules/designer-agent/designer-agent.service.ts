import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ValidateAgentDesignDto } from './dto/validate-agent-design.dto';
import {
  DESIGN_AGENT_INSTRUCTIONS,
  DESIGN_AGENT_OUTPUT_SCHEMA,
  DESIGN_AGENT_PROTOCOL_VERSION,
} from './designer-agent.resource';

@Injectable()
export class DesignerAgentService {
  constructor(private readonly prisma: PrismaService) {}

  async getContext(screenId: string) {
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      include: {
        widgets: {
          include: { bindings: true, actions: true },
          orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!screen) throw new NotFoundException('Screen not found');

    const [widgetDefinitions, tags] = await Promise.all([
      this.prisma.widgetDefinition.findMany({
        where: { isActive: true },
        orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          type: true,
          name: true,
          category: true,
          description: true,
          defaultWidth: true,
          defaultHeight: true,
          defaultConfig: true,
          propertySchema: true,
        },
      }),
      this.prisma.tag.findMany({
        where: { datasource: { gateway: { projectId: screen.projectId } } },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          address: true,
          dataType: true,
          access: true,
          unit: true,
          config: true,
        },
      }),
    ]);

    return {
      protocolVersion: DESIGN_AGENT_PROTOCOL_VERSION,
      instructions: DESIGN_AGENT_INSTRUCTIONS,
      outputSchema: DESIGN_AGENT_OUTPUT_SCHEMA,
      screen: {
        id: screen.id,
        projectId: screen.projectId,
        name: screen.name,
        description: screen.description,
        type: screen.type,
        width: screen.width,
        height: screen.height,
        background: screen.background,
        config: screen.config,
        widgets: screen.widgets.map((widget) => ({
          id: widget.id,
          name: widget.name,
          type: widget.type,
          parentWidgetId: widget.parentWidgetId,
          position: {
            x: widget.x,
            y: widget.y,
            width: widget.width,
            height: widget.height,
            rotation: widget.rotation,
            zIndex: widget.zIndex,
          },
          visible: widget.visible,
          locked: widget.locked,
          config: widget.config,
          bindings: widget.bindings,
          actions: widget.actions,
        })),
      },
      widgetDefinitions,
      tags,
    };
  }

  async validate(screenId: string, proposal: ValidateAgentDesignDto) {
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { projectId: true, width: true, height: true },
    });
    if (!screen) throw new NotFoundException('Screen not found');

    const widgets = proposal.design.widgets;
    const types = [
      ...new Set(widgets.map((widget) => widget.type.trim().toUpperCase())),
    ];
    const definitions = await this.prisma.widgetDefinition.findMany({
      where: { type: { in: types }, isActive: true },
      select: { type: true },
    });
    const validTypes = new Set(
      definitions.map((definition) => definition.type),
    );
    const invalidTypes = types.filter((type) => !validTypes.has(type));
    if (invalidTypes.length > 0) {
      throw new BadRequestException(
        `Unsupported widget types: ${invalidTypes.join(', ')}`,
      );
    }

    const bindingTagIds = [
      ...new Set(
        widgets.flatMap((widget) =>
          (widget.bindings ?? []).map((binding) => binding.tagId),
        ),
      ),
    ];
    if (bindingTagIds.length > 0) {
      const validTagCount = await this.prisma.tag.count({
        where: {
          id: { in: bindingTagIds },
          datasource: { gateway: { projectId: screen.projectId } },
        },
      });
      if (validTagCount !== bindingTagIds.length) {
        throw new BadRequestException(
          'Every binding tag must belong to the screen project',
        );
      }
    }

    const warnings: string[] = [];
    widgets.forEach((widget, index) => {
      const position = widget.position;
      if (!position) return;
      const right = (position.x ?? 0) + (position.width ?? 0);
      const bottom = (position.y ?? 0) + (position.height ?? 0);
      if (
        (position.x ?? 0) < 0 ||
        (position.y ?? 0) < 0 ||
        right > screen.width ||
        bottom > screen.height
      ) {
        warnings.push(
          `Widget ${widget.name || index + 1} extends outside the screen bounds`,
        );
      }
    });

    return {
      valid: true,
      warnings,
      normalizedProposal: {
        assistantMessage: proposal.assistantMessage.trim(),
        design: {
          ...proposal.design,
          widgets: widgets.map((widget) => ({
            ...widget,
            name: widget.name.trim(),
            type: widget.type.trim().toUpperCase(),
            config: this.jsonObject(widget.config),
          })),
        },
      },
    };
  }

  private jsonObject(value?: Record<string, unknown>): Prisma.JsonObject {
    return (value ?? {}) as Prisma.JsonObject;
  }
}
