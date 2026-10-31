import { Prisma } from '@prisma/client';
import { isUuid, type DocNode } from '../../hmi-core';

/** Restore representable bindings and preserved legacy bindings from a document. */
export function projectedBindings(node: DocNode) {
  const ids = (node.meta?.bindingIds ?? {}) as Record<string, unknown>;
  const rows = Object.entries(node.bindings ?? {}).map(
    ([property, binding]) => ({
      ...(isUuid(ids[property]) ? { id: ids[property] as string } : {}),
      widgetId: node.id,
      tagId: binding.tagId,
      property,
      bindingType:
        binding.mode === 'write'
          ? 'WRITE'
          : binding.mode === 'readwrite'
            ? 'TWO_WAY'
            : 'READ',
      config: {
        ...(binding.transform ?? {}),
        ...(binding.expression ? { expression: binding.expression } : {}),
      } as Prisma.InputJsonValue,
    }),
  );
  const kept = Array.isArray(node.meta?.legacyBindings)
    ? node.meta.legacyBindings
    : [];
  for (const value of kept) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const binding = value as Record<string, unknown>;
    if (!isUuid(binding.tagId) || typeof binding.property !== 'string')
      continue;
    rows.push({
      ...(isUuid(binding.id) ? { id: binding.id as string } : {}),
      widgetId: node.id,
      tagId: binding.tagId as string,
      property: binding.property,
      bindingType:
        typeof binding.bindingType === 'string' ? binding.bindingType : 'READ',
      config: (binding.config ??
        binding.transform ??
        {}) as Prisma.InputJsonValue,
    });
  }
  return rows;
}
