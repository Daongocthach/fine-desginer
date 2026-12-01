import type { SaveScreenDesignDto } from '../screens/dto/save-screen-design.dto';

/**
 * The assistant designs UI only: binding lists in model operations are
 * dropped, so new widgets come unbound and existing ones keep theirs.
 */
export function dropBindings(operations: unknown) {
  if (!Array.isArray(operations)) return;
  for (const operation of operations as unknown[]) {
    const widget =
      operation && typeof operation === 'object'
        ? (operation as Record<string, unknown>).widget
        : undefined;
    if (widget && typeof widget === 'object' && !Array.isArray(widget))
      delete (widget as Record<string, unknown>).bindings;
  }
}

/**
 * UPDATE_WIDGET patches may omit the name and type of the widget they
 * change; fill them in from the current document before DTO validation.
 */
export function completeWidgetPatches(
  baseDocument: SaveScreenDesignDto,
  operations: unknown,
) {
  if (!Array.isArray(operations)) return;
  const byId = new Map(
    baseDocument.widgets.map((widget) => [widget.id, widget]),
  );
  for (const operation of operations as unknown[]) {
    if (!operation || typeof operation !== 'object') continue;
    const { type, widgetId, widget } = operation as Record<string, unknown>;
    if (
      type !== 'UPDATE_WIDGET' ||
      typeof widgetId !== 'string' ||
      !widget ||
      typeof widget !== 'object' ||
      Array.isArray(widget)
    )
      continue;
    const current = byId.get(widgetId);
    if (!current) continue;
    const patch = widget as Record<string, unknown>;
    patch.name ??= current.name;
    patch.type ??= current.type;
  }
}
