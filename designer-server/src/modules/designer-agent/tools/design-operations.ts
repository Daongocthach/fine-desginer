import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { SaveScreenDesignDto } from '../../screens/dto/save-screen-design.dto';
import type { AgentDesignOperationDto } from '../dto/agent-design-operation.dto';

/** Copy of an object without its undefined fields. */
export function definedFields<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined),
  ) as T;
}

/**
 * Applies typed widget operations to a copy of a screen document.
 * `ignoreMissingRemovals` skips removing a widget that is already gone, for
 * proposals replayed on a newer document where someone else removed it.
 */
export function applyDesignOperations(
  base: SaveScreenDesignDto,
  operations: AgentDesignOperationDto[],
  options: { ignoreMissingRemovals?: boolean } = {},
): SaveScreenDesignDto {
  const next = structuredClone(base);
  const widgets = new Map(next.widgets.map((widget) => [widget.id!, widget]));

  for (const operation of operations) {
    if (operation.type === 'ADD_WIDGET') {
      if (!operation.widget || operation.widgetId || operation.screen)
        throw new BadRequestException('Invalid ADD_WIDGET operation');
      const widget = structuredClone(operation.widget);
      widget.id ??= randomUUID();
      if (widgets.has(widget.id))
        throw new BadRequestException(`Duplicate widget ID: ${widget.id}`);
      widgets.set(widget.id, widget);
      continue;
    }
    if (operation.type === 'UPDATE_WIDGET') {
      if (!operation.widgetId || !operation.widget || operation.screen)
        throw new BadRequestException('Invalid UPDATE_WIDGET operation');
      if (!widgets.has(operation.widgetId))
        throw new BadRequestException(
          `Widget not found: ${operation.widgetId}`,
        );
      if (operation.widget.id && operation.widget.id !== operation.widgetId)
        throw new BadRequestException('Updated widget ID cannot change');
      const current = widgets.get(operation.widgetId)!;
      // DTO instances carry undefined keys for omitted fields; a patch only
      // changes the fields it sets.
      const patch = definedFields(structuredClone(operation.widget));
      widgets.set(operation.widgetId, {
        ...current,
        ...patch,
        id: operation.widgetId,
        position: patch.position
          ? { ...current.position, ...definedFields(patch.position) }
          : current.position,
        // Patches carry only changed config keys.
        config: patch.config
          ? { ...current.config, ...patch.config }
          : current.config,
        bindings: patch.bindings ?? current.bindings,
        actions: patch.actions ?? current.actions,
      });
      continue;
    }
    if (operation.type === 'REMOVE_WIDGET') {
      if (!operation.widgetId || operation.widget || operation.screen)
        throw new BadRequestException('Invalid REMOVE_WIDGET operation');
      if (!widgets.delete(operation.widgetId) && !options.ignoreMissingRemovals)
        throw new BadRequestException(
          `Widget not found: ${operation.widgetId}`,
        );
      continue;
    }
    if (operation.type === 'UPDATE_SCREEN') {
      if (!operation.screen || operation.widget || operation.widgetId)
        throw new BadRequestException('Invalid UPDATE_SCREEN operation');
      const { name, description, background, width, height } = operation.screen;
      next.screen = {
        ...next.screen,
        ...(name === undefined ? {} : { name }),
        ...(description === undefined ? {} : { description }),
        ...(background === undefined ? {} : { background }),
        ...(width === undefined ? {} : { width }),
        ...(height === undefined ? {} : { height }),
      };
    }
  }

  next.widgets = [...widgets.values()];
  return next;
}
