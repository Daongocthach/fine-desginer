/** Validation and normalization of submitted screens and screen designs (ScreensService). */
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { UpdateScreenDto } from './dto/update-screen.dto';
import {
  ScreenDesignMetadataDto,
  ScreenDesignWidgetDto,
} from './dto/save-screen-design.dto';
import { CreateScreenDto } from './dto/create-screen.dto';
import { migrateRetiredEquipment } from '../../hmi-core/retired-equipment';
import { withoutRetiredActions } from '../../hmi-core/runtime-retired';
import {
  MAX_ACTIONS_PER_SOURCE,
  normalizeAction,
  withSortOrder,
} from '../../common/validation/widget-actions';
import { assertTextTemplateShape } from '../../common/validation/text-template';
import { randomUUID } from 'node:crypto';

export function createData(
  dto: CreateScreenDto,
): Prisma.ScreenUncheckedCreateInput {
  return {
    ...dto,
    name: dto.name.trim(),
    description: dto.description?.trim() || null,
    background: dto.background?.trim() || '#ffffff',
    config: (dto.config ?? {}) as Prisma.InputJsonValue,
  };
}

export function updateData(
  dto: UpdateScreenDto,
): Prisma.ScreenUncheckedUpdateInput {
  const { width: _width, height: _height, ...screenData } = dto;
  return {
    ...screenData,
    name: dto.name?.trim(),
    description:
      dto.description === undefined
        ? undefined
        : dto.description.trim() || null,
    background:
      dto.background === undefined ? undefined : dto.background.trim() || null,
    config: dto.config as Prisma.InputJsonValue | undefined,
  };
}

export async function updateDesignScreen(
  tx: Prisma.TransactionClient,
  id: string,
  dto: ScreenDesignMetadataDto,
) {
  const current = await tx.screen.findUniqueOrThrow({
    where: { id },
    select: {
      projectId: true,
      type: true,
      isStartup: true,
      project: { select: { screenWidth: true, screenHeight: true } },
    },
  });
  const type = current.type === 'POPUP' ? 'POPUP' : 'PAGE';
  if (dto.isStartup) {
    await tx.screen.updateMany({
      where: {
        projectId: current.projectId,
        isStartup: true,
        id: { not: id },
      },
      data: { isStartup: false },
    });
  }

  await assertScreenRuntimeConfig(tx, current.projectId, id, dto.config);
  const { width: _width, height: _height, ...screenData } = dto;
  return tx.screen.update({
    where: { id },
    data: {
      ...screenData,
      name: dto.name?.trim(),
      description:
        dto.description === undefined
          ? undefined
          : dto.description.trim() || null,
      type,
      // Popups keep their own size; pages always follow the project screen size.
      width: type === 'POPUP' ? dto.width : current.project.screenWidth,
      height: type === 'POPUP' ? dto.height : current.project.screenHeight,
      background:
        dto.background === undefined
          ? undefined
          : dto.background.trim() || null,
      config: dto.config as Prisma.InputJsonValue | undefined,
    },
  });
}

export function prepareDesignWidgets(input: ScreenDesignWidgetDto[]) {
  const widgets = input.map((source) => {
    const widget = migrateRetiredEquipment(source);
    return {
      ...widget,
      id: widget.id ?? randomUUID(),
      type: widget.type.trim().toUpperCase(),
      name: widget.name.trim(),
    };
  });
  const ids = new Set<string>();
  for (const widget of widgets) {
    if (!widget.name) throw new BadRequestException('Widget name is required');
    if (ids.has(widget.id)) {
      throw new BadRequestException(`Duplicate widget id: ${widget.id}`);
    }
    ids.add(widget.id);
    assertValidPosition(widget);
    assertTextTemplateShape(widget.config, widget.name);
  }

  for (const widget of widgets) {
    if (!widget.parentWidgetId) continue;
    if (
      widget.parentWidgetId === widget.id ||
      !ids.has(widget.parentWidgetId)
    ) {
      throw new BadRequestException(
        'Parent widget must belong to the submitted screen design',
      );
    }
  }
  assertNoWidgetCycles(widgets);
  return widgets;
}

/**
 * `config.masterScreenId` (frame screen) must be another screen of the same
 * project that has no master itself; `config.scaleMode` one of the runtime modes.
 */
export async function assertScreenRuntimeConfig(
  tx: Prisma.TransactionClient,
  projectId: string,
  screenId: string,
  config: Record<string, unknown> | undefined,
) {
  if (!config) return;
  const scaleMode = config.scaleMode;
  if (
    scaleMode !== undefined &&
    scaleMode !== null &&
    !['fit', 'fitWidth', 'stretch', 'none'].includes(String(scaleMode))
  )
    throw new BadRequestException(
      'config.scaleMode must be fit, fitWidth, stretch or none',
    );
  const masterId = config.masterScreenId;
  if (masterId === undefined || masterId === null || masterId === '') return;
  if (
    typeof masterId !== 'string' ||
    masterId === screenId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      masterId,
    )
  )
    throw new BadRequestException(
      'config.masterScreenId must be another screen of the project',
    );
  const master = await tx.screen.findFirst({
    where: { id: masterId, projectId },
    select: { config: true },
  });
  if (!master)
    throw new BadRequestException(
      'config.masterScreenId must be another screen of the project',
    );
  const masterConfig = jsonObject(master.config ?? {});
  if (masterConfig.masterScreenId)
    throw new BadRequestException(
      'The master screen uses a master screen itself; only one level is supported',
    );
}

export function prepareDesignBindings(
  widgets: Array<ScreenDesignWidgetDto & { id: string }>,
) {
  const bindings: Array<{
    id: string;
    widgetId: string;
    tagId: string;
    property: string;
    bindingType: 'READ' | 'WRITE' | 'TWO_WAY';
    config: Record<string, unknown>;
  }> = [];
  for (const widget of widgets) {
    const properties = new Set<string>();
    for (const binding of widget.bindings ?? []) {
      const property = binding.property.trim();
      if (!property) {
        throw new BadRequestException('Binding property is required');
      }
      if (properties.has(property)) {
        throw new BadRequestException(
          `Duplicate binding property on widget: ${property}`,
        );
      }
      properties.add(property);
      bindings.push({
        id: binding.id ?? randomUUID(),
        widgetId: widget.id,
        tagId: binding.tagId,
        property,
        bindingType: binding.bindingType ?? 'READ',
        config: {
          ...(binding.config ?? binding.transform ?? {}),
          ...(binding.expression === undefined
            ? {}
            : { expression: binding.expression }),
        },
      });
    }
  }
  return bindings;
}

/**
 * Actions of every widget, normalized (upper-case names, aliases resolved),
 * checked against the event model and numbered within each event chain.
 */
export function prepareDesignActions(
  widgets: Array<ScreenDesignWidgetDto & { id: string }>,
) {
  return widgets.flatMap((widget) => {
    const list = withoutRetiredActions(widget.actions);
    if (list.length > MAX_ACTIONS_PER_SOURCE)
      throw new BadRequestException(
        `Widget ${widget.name}: at most ${MAX_ACTIONS_PER_SOURCE} actions`,
      );
    const normalized = list.map((action) => {
      if (!action.event.trim() || !(action.action ?? action.type)?.trim()) {
        throw new BadRequestException(
          'Widget action event and action are required',
        );
      }
      return {
        ...normalizeAction(action, 'widget', `Widget ${widget.name}`),
        id: action.id ?? randomUUID(),
        widgetId: widget.id,
        widgetName: widget.name,
        sortOrder: action.sortOrder,
      };
    });
    return withSortOrder(normalized);
  });
}

export function assertValidPosition(widget: ScreenDesignWidgetDto) {
  const position = widget.position;
  if (!position) return;
  if (
    (position.x !== undefined &&
      (!Number.isFinite(position.x) ||
        position.x < -1000000 ||
        position.x > 1000000)) ||
    (position.y !== undefined &&
      (!Number.isFinite(position.y) ||
        position.y < -1000000 ||
        position.y > 1000000)) ||
    (position.rotation !== undefined &&
      (!Number.isFinite(position.rotation) ||
        position.rotation < -36000 ||
        position.rotation > 36000)) ||
    (position.zIndex !== undefined &&
      (!Number.isInteger(position.zIndex) ||
        position.zIndex < -1000000 ||
        position.zIndex > 1000000))
  ) {
    throw new BadRequestException('Widget position contains an invalid value');
  }
  if (
    (position.width !== undefined &&
      (!Number.isFinite(position.width) ||
        position.width < 1 ||
        position.width > 100000)) ||
    (position.height !== undefined &&
      (!Number.isFinite(position.height) ||
        position.height < 1 ||
        position.height > 100000))
  ) {
    throw new BadRequestException(
      'Widget width and height must be between 1 and 100000',
    );
  }
}

export function assertNoWidgetCycles(
  widgets: Array<ScreenDesignWidgetDto & { id: string }>,
) {
  const parentById = new Map(
    widgets.map((widget) => [widget.id, widget.parentWidgetId ?? null]),
  );
  for (const widget of widgets) {
    const visited = new Set<string>();
    let current: string | null | undefined = widget.id;
    while (current) {
      if (visited.has(current)) {
        throw new BadRequestException('Widget hierarchy cannot contain cycles');
      }
      visited.add(current);
      current = parentById.get(current);
    }
  }
}

export function assertPopupWidgetBounds(
  widgets: Array<ScreenDesignWidgetDto & { id: string }>,
  screenWidth: number,
  screenHeight: number,
) {
  const widgetsById = new Map(widgets.map((widget) => [widget.id, widget]));
  for (const widget of widgets) {
    if (widget.type !== 'POPUP') continue;
    const position = widget.position;
    const parent = widget.parentWidgetId
      ? widgetsById.get(widget.parentWidgetId)
      : undefined;
    const ownerPosition = parent?.position;
    const owner = parent
      ? {
          x: ownerPosition?.x ?? 0,
          y: ownerPosition?.y ?? 0,
          width: ownerPosition?.width ?? 100,
          height: ownerPosition?.height ?? 100,
        }
      : { x: 0, y: 0, width: screenWidth, height: screenHeight };
    const parentOwner = parent
      ? {
          x: Math.max(0, owner.x),
          y: Math.max(0, owner.y),
          width: Math.max(
            0,
            Math.min(screenWidth, owner.x + owner.width) - Math.max(0, owner.x),
          ),
          height: Math.max(
            0,
            Math.min(screenHeight, owner.y + owner.height) -
              Math.max(0, owner.y),
          ),
        }
      : owner;
    const x = position?.x ?? 0;
    const y = position?.y ?? 0;
    const width = position?.width ?? 600;
    const height = position?.height ?? 400;
    if (
      (position?.rotation ?? 0) !== 0 ||
      x < parentOwner.x ||
      y < parentOwner.y ||
      x + width > parentOwner.x + parentOwner.width ||
      y + height > parentOwner.y + parentOwner.height
    ) {
      throw new BadRequestException(
        'Popup widget must stay inside its parent component or screen and cannot be rotated',
      );
    }
  }
}

export function jsonObject(value: Prisma.JsonValue): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
