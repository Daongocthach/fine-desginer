import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { validateWidgetCode } from '../../common/validation/widget-code';
import { PrismaService } from '../../database/prisma.service';
import { ICON_DATA_PROPERTIES } from '../../hmi-core/icon-bindings';
import { migrateRetiredEquipment } from '../../hmi-core/retired-equipment';
import { normalizeActionType } from '../../hmi-core/script-actions';
import { parsePartBindingProperty } from '../hmi/model-parts';
import {
  objectBindingError,
  parseObjectBindingProperty,
} from './tools/model-object-bindings';
import { SaveScreenDesignDto } from '../screens/dto/save-screen-design.dto';
import {
  DESIGN_AGENT_INSTRUCTIONS,
  DESIGN_AGENT_OUTPUT_SCHEMA,
  DESIGN_AGENT_PROTOCOL_VERSION,
} from './designer-agent.resource';
import { AgentDesignOperationDto } from './dto/agent-design-operation.dto';
import { ValidateAgentDesignDto } from './dto/validate-agent-design.dto';
import { PALETTE_WIDGET_TYPES } from './tools/agent-tool-data';
import { applyDesignOperations } from './tools/design-operations';

/** Validates agent proposals against the screen and builds design documents. */
export class AgentProposalValidator {
  constructor(private readonly prisma: PrismaService) {}

  async getContext(screenId: string) {
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      include: {
        widgets: {
          include: {
            bindings: true,
            actions: { orderBy: [{ event: 'asc' }, { sortOrder: 'asc' }] },
          },
          orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!screen) throw new NotFoundException('Screen not found');

    const [widgetDefinitions, tags] = await Promise.all([
      // The model designs with the designer palette types only.
      this.prisma.widgetDefinition.findMany({
        where: { isActive: true, type: { in: [...PALETTE_WIDGET_TYPES] } },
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
        where: { projectId: screen.projectId },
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
        designVersion: screen.designVersion,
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

  /**
   * Checks a candidate design. `pendingTagIds` are tags the same proposal
   * creates; bindings may use them before they exist. `existingBindings`
   * ("widgetId|property") are already on the screen and are not re-checked
   * against the catalog (e.g. chart series bindings like "series_2").
   */
  async validate(
    screenId: string,
    proposal: ValidateAgentDesignDto,
    pendingTagIds: ReadonlySet<string> = new Set(),
    existingBindings: ReadonlySet<string> = new Set(),
  ) {
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { projectId: true, width: true, height: true },
    });
    if (!screen) throw new NotFoundException('Screen not found');

    if (!proposal.design)
      throw new BadRequestException('Proposal design is required');
    let widgets = proposal.design.widgets;
    if (!Array.isArray(widgets) || widgets.length > 1000)
      throw new BadRequestException('Tối đa 1000 widget.');
    widgets = widgets.map(migrateRetiredEquipment);
    proposal.design.widgets = widgets;
    const ids = new Set<string>();
    for (const widget of widgets) {
      widget.id ??= randomUUID();
      if (ids.has(widget.id))
        throw new BadRequestException('Duplicate widget ID');
      ids.add(widget.id);
      if (!widget.name.trim())
        throw new BadRequestException('Widget name is required');
      await validateWidgetCode(
        this.prisma,
        screen.projectId,
        widget.config ?? {},
      );
      const properties = (widget.bindings ?? []).map((binding) =>
        binding.property.trim(),
      );
      if (
        properties.some((property) => !property) ||
        new Set(properties).size !== properties.length
      )
        throw new BadRequestException('Invalid or duplicate binding property');
      if (
        (widget.actions ?? []).some(
          (action) =>
            !action.event.trim() || !(action.action ?? action.type)?.trim(),
        )
      )
        throw new BadRequestException('Invalid widget action');
    }
    const byId = new Map(widgets.map((widget) => [widget.id, widget]));
    for (const widget of widgets) {
      const visited = new Set([widget.id]);
      let parent = widget.parentWidgetId;
      while (parent) {
        if (!ids.has(parent) || visited.has(parent))
          throw new BadRequestException('Invalid widget parent hierarchy');
        visited.add(parent);
        parent = byId.get(parent)?.parentWidgetId;
      }
    }
    const types = [
      ...new Set(widgets.map((widget) => widget.type.trim().toUpperCase())),
    ];
    const definitions = await this.prisma.widgetDefinition.findMany({
      where: { type: { in: types }, isActive: true },
      select: {
        type: true,
        defaultWidth: true,
        defaultHeight: true,
        defaultConfig: true,
        propertySchema: true,
      },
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

    const definitionsByType = new Map(
      definitions.map((definition) => [definition.type, definition]),
    );
    for (const widget of widgets) {
      const definition = definitionsByType.get(
        widget.type.trim().toUpperCase(),
      )!;
      const propertySchema = this.jsonObject(
        definition.propertySchema as Record<string, unknown>,
      );
      const bindable = Array.isArray(propertySchema.bindable)
        ? new Set(
            propertySchema.bindable.filter(
              (property): property is string => typeof property === 'string',
            ),
          )
        : undefined;
      if (bindable && widget.type.toUpperCase() === 'ICON') {
        for (const property of ICON_DATA_PROPERTIES) bindable.add(property);
      }
      // Charts bind one tag per series (`series_<id>`, legacy `value`/`value2`).
      const seriesProperty = (property: string) =>
        bindable?.has('series') === true &&
        (/^series_[\w-]+$/.test(property) ||
          property === 'value' ||
          property === 'value2');
      // MODEL_3D binds per part (`part_<key>_spin`…), checked by bind_tags against the model.
      const partProperty = (property: string) =>
        definition.type === 'MODEL_3D' &&
        parsePartBindingProperty(property) !== undefined;
      // MODEL_3D scene objects bind `obj_<id>_<property|signal key>`, checked against config.objects.
      const objectProperty = (property: string) => {
        if (
          definition.type !== 'MODEL_3D' ||
          !parseObjectBindingProperty(property) ||
          existingBindings.has(`${widget.id}|${property}`)
        )
          return false;
        const error = objectBindingError(widget.config, property);
        if (error)
          throw new BadRequestException(`Widget ${widget.name}: ${error}`);
        return true;
      };
      if (
        bindable &&
        (widget.bindings ?? []).some((binding) => {
          const property = binding.property.trim();
          return (
            !bindable.has(property) &&
            !seriesProperty(property) &&
            !partProperty(property) &&
            !objectProperty(property) &&
            !existingBindings.has(`${widget.id}|${binding.property}`)
          );
        })
      ) {
        throw new BadRequestException(
          `Widget ${widget.name} contains a binding not supported by ${definition.type}`,
        );
      }
      const allowedActions = Array.isArray(propertySchema.actions)
        ? new Set(
            propertySchema.actions
              .filter((action): action is string => typeof action === 'string')
              .map((action) => normalizeActionType(action)),
          )
        : undefined;
      if (
        allowedActions &&
        (widget.actions ?? []).some(
          (action) =>
            !allowedActions.has(
              normalizeActionType((action.action ?? action.type)!),
            ),
        )
      ) {
        throw new BadRequestException(
          `Widget ${widget.name} contains an action not supported by ${definition.type}`,
        );
      }
    }

    const bindingTagIds = [
      ...new Set(
        widgets.flatMap((widget) =>
          (widget.bindings ?? []).map((binding) => binding.tagId),
        ),
      ),
    ].filter((tagId) => !pendingTagIds.has(tagId));
    if (bindingTagIds.length > 0) {
      const validTagCount = await this.prisma.tag.count({
        where: {
          id: { in: bindingTagIds },
          projectId: screen.projectId,
        },
      });
      if (validTagCount !== bindingTagIds.length) {
        throw new BadRequestException(
          'Every binding tag must belong to the screen project',
        );
      }
    }

    const warnings: string[] = [];
    for (const widget of widgets) {
      const definition = definitionsByType.get(
        widget.type.trim().toUpperCase(),
      )!;
      widget.position = {
        x: 0,
        y: 0,
        width: definition.defaultWidth,
        height: definition.defaultHeight,
        rotation: 0,
        zIndex: 0,
        ...widget.position,
      };
      widget.config = {
        ...this.jsonObject(definition.defaultConfig as Record<string, unknown>),
        ...widget.config,
      };
    }
    const screenWidth = proposal.design.screen?.width ?? screen.width;
    const screenHeight = proposal.design.screen?.height ?? screen.height;
    widgets.forEach((widget, index) => {
      const position = widget.position;
      if (!position) return;
      const right = (position.x ?? 0) + (position.width ?? 0);
      const bottom = (position.y ?? 0) + (position.height ?? 0);
      if (
        (position.x ?? 0) < 0 ||
        (position.y ?? 0) < 0 ||
        right > screenWidth ||
        bottom > screenHeight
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

  /** "widgetId|property" of the bindings a document already has. */
  savedBindings(document: SaveScreenDesignDto): Set<string> {
    return new Set(
      document.widgets.flatMap((widget) =>
        (widget.bindings ?? []).map(
          (binding) => `${widget.id}|${binding.property}`,
        ),
      ),
    );
  }

  documentFromContext(
    context: Awaited<ReturnType<AgentProposalValidator['getContext']>>,
  ): SaveScreenDesignDto {
    return {
      screen: {
        name: context.screen.name,
        description: context.screen.description ?? undefined,
        background: context.screen.background ?? undefined,
        ...(context.screen.width !== undefined
          ? { width: context.screen.width }
          : {}),
        ...(context.screen.height !== undefined
          ? { height: context.screen.height }
          : {}),
      },
      widgets: context.screen.widgets.map((widget) => ({
        id: widget.id,
        name: widget.name,
        type: widget.type,
        parentWidgetId: widget.parentWidgetId,
        position: widget.position,
        visible: widget.visible,
        locked: widget.locked,
        config: this.jsonObject(widget.config as Record<string, unknown>),
        bindings: widget.bindings.map((binding) => ({
          id: binding.id,
          tagId: binding.tagId,
          property: binding.property,
          bindingType: binding.bindingType as 'READ' | 'WRITE' | 'TWO_WAY',
          config: this.jsonObject(binding.config as Record<string, unknown>),
        })),
        actions: widget.actions.map((action) => ({
          id: action.id,
          event: action.event,
          action: action.action,
          target: action.target ?? undefined,
          config: this.jsonObject(action.config as Record<string, unknown>),
          ...(typeof action.sortOrder === 'number'
            ? { sortOrder: action.sortOrder }
            : {}),
        })),
      })),
    };
  }

  applyOperations(
    base: SaveScreenDesignDto,
    operations: AgentDesignOperationDto[],
  ): SaveScreenDesignDto {
    return applyDesignOperations(base, operations);
  }

  diffOperations(
    base: SaveScreenDesignDto,
    next: SaveScreenDesignDto,
  ): AgentDesignOperationDto[] {
    const operations: AgentDesignOperationDto[] = [];
    const screen = {
      ...(base.screen?.name === next.screen?.name
        ? {}
        : { name: next.screen?.name }),
      ...(base.screen?.description === next.screen?.description
        ? {}
        : { description: next.screen?.description }),
      ...(base.screen?.background === next.screen?.background
        ? {}
        : { background: next.screen?.background }),
      ...(next.screen?.width === undefined ||
      base.screen?.width === next.screen?.width
        ? {}
        : { width: next.screen.width }),
      ...(next.screen?.height === undefined ||
      base.screen?.height === next.screen?.height
        ? {}
        : { height: next.screen.height }),
    };
    if (Object.keys(screen).length > 0)
      operations.push({ type: 'UPDATE_SCREEN', screen });

    const baseById = new Map(
      base.widgets
        .filter((widget) => widget.id)
        .map((widget) => [widget.id!, widget]),
    );
    const nextById = new Map(
      next.widgets
        .filter((widget) => widget.id)
        .map((widget) => [widget.id!, widget]),
    );
    for (const [widgetId] of baseById) {
      if (!nextById.has(widgetId))
        operations.push({ type: 'REMOVE_WIDGET', widgetId });
    }
    for (const widget of next.widgets) {
      if (!widget.id || !baseById.has(widget.id)) {
        operations.push({ type: 'ADD_WIDGET', widget });
      } else if (
        JSON.stringify(baseById.get(widget.id)) !== JSON.stringify(widget)
      ) {
        operations.push({
          type: 'UPDATE_WIDGET',
          widgetId: widget.id,
          widget,
        });
      }
    }
    return operations;
  }

  jsonObject(value?: Record<string, unknown>): Prisma.JsonObject {
    return (value ?? {}) as Prisma.JsonObject;
  }
}
