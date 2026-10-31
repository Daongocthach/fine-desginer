/** Structure operations of applyTransaction: setLayout, group and ungroup. */
import {
  assertUnlocked,
  Draft,
  occupiedCells,
  TransactionError,
} from './commands-draft';
import type { OperationOf, TransactionContext } from './commands';
import { layoutModeOf } from './document';
import {
  stackedPositions,
  absoluteContentOrigin,
  convertPlacement,
  paddingOf,
  fixedSizeOf,
} from './layout';
import type { DocNode, GridPlacement, NodeId } from './types';

export function applySetLayout(
  draft: Draft,
  operation: OperationOf<'setLayout'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const node = draft.node(operation.nodeId, opIndex);
  if (node.type !== 'container')
    throw new TransactionError('Only containers have a layout', opIndex);
  assertUnlocked(draft, node.id, opIndex, ctx);
  const fromMode = layoutModeOf(node);
  const edited = draft.edit(node.id, opIndex);
  edited.layout = structuredClone(operation.layout);
  const toMode = operation.layout.mode;
  const children = (node.children ?? []).map((id) => draft.node(id, opIndex));
  const stacked =
    fromMode !== 'free' && toMode === 'free' && !operation.childRects
      ? stackedPositions(node, children, ctx.resolver)
      : undefined;
  const origin =
    operation.origin ??
    absoluteContentOrigin(draft.nodes, node.id, draft.parents);
  const occupied: GridPlacement[] = [];
  for (const child of children) {
    if (fromMode === toMode && toMode !== 'grid') continue;
    if (fromMode === toMode && child.placement.kind === 'grid') {
      occupied.push(child.placement);
      continue;
    }
    const childEdit = draft.edit(child.id, opIndex);
    if (stacked) {
      const converted = convertPlacement({
        node: child,
        target: edited,
        resolver: ctx.resolver,
      });
      childEdit.size = converted.size;
      childEdit.placement = {
        kind: 'free',
        x: stacked[child.id].x,
        y: stacked[child.id].y,
      };
      continue;
    }
    const converted = convertPlacement({
      node: child,
      target: edited,
      rect: operation.childRects?.[child.id],
      targetOrigin: origin
        ? {
            x: origin.x - paddingOf(node) + (operation.layout.padding ?? 0),
            y: origin.y - paddingOf(node) + (operation.layout.padding ?? 0),
          }
        : undefined,
      occupied,
      resolver: ctx.resolver,
    });
    childEdit.placement = converted.placement;
    childEdit.size = converted.size;
    if (converted.placement.kind === 'grid') occupied.push(converted.placement);
    draft.notes.push(...converted.notes);
  }
  return;
}

export function applyGroup(
  draft: Draft,
  operation: OperationOf<'group'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const ids = [...new Set(operation.nodeIds)];
  if (ids.length === 0) throw new TransactionError('Nothing to group', opIndex);
  if (draft.nodes[operation.groupId])
    throw new TransactionError(
      `Node id "${operation.groupId}" already exists`,
      opIndex,
    );
  const parentIds = new Set(ids.map((id) => draft.parents.get(id)));
  if (parentIds.size !== 1 || parentIds.has(undefined))
    throw new TransactionError('Only siblings can be grouped', opIndex);
  const parentId = [...parentIds][0] as NodeId;
  const parent = draft.node(parentId, opIndex);
  assertUnlocked(draft, parentId, opIndex, ctx, 'group inside');
  for (const id of ids) {
    assertUnlocked(draft, id, opIndex, ctx, 'group');
    const member = draft.node(id, opIndex);
    if (member.type === 'container' && member.variant === 'popup')
      throw new TransactionError('Popups cannot be grouped', opIndex);
  }
  const order = parent.children ?? [];
  const sorted = ids.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const insertIndex = order.indexOf(sorted[0]);
  const mode = parent.type === 'component' ? 'free' : layoutModeOf(parent);
  const members = sorted.map((id) => draft.node(id, opIndex));
  let group: DocNode;
  if (mode === 'free') {
    const boxes = members.map((member) => {
      const placement =
        member.placement.kind === 'free' ? member.placement : { x: 0, y: 0 };
      return {
        x: placement.x,
        y: placement.y,
        w: fixedSizeOf(member, 'width', 100),
        h: fixedSizeOf(member, 'height', 100),
      };
    });
    const minX = Math.min(...boxes.map((box) => box.x));
    const minY = Math.min(...boxes.map((box) => box.y));
    const maxX = Math.max(...boxes.map((box) => box.x + box.w));
    const maxY = Math.max(...boxes.map((box) => box.y + box.h));
    group = {
      id: operation.groupId,
      name: operation.name ?? 'Group',
      type: 'container',
      layout: { mode: 'free' },
      children: [],
      placement: { kind: 'free', x: minX, y: minY },
      size: {
        width: { mode: 'fixed', value: Math.max(1, maxX - minX) },
        height: { mode: 'fixed', value: Math.max(1, maxY - minY) },
      },
    };
    members.forEach((member, index) => {
      const edited = draft.edit(member.id, opIndex);
      edited.placement = {
        ...(member.placement.kind === 'free' ? member.placement : {}),
        kind: 'free',
        x: boxes[index].x - minX,
        y: boxes[index].y - minY,
      };
      edited.size = convertPlacement({ node: member, target: group }).size;
    });
  } else {
    const direction =
      parent.layout?.mode === 'flex' ? parent.layout.direction : 'row';
    const first = members[0];
    group = {
      id: operation.groupId,
      name: operation.name ?? 'Group',
      type: 'container',
      layout: {
        mode: 'flex',
        direction,
        gap:
          parent.layout && parent.layout.mode !== 'free'
            ? (parent.layout.gap ?? 0)
            : 0,
      },
      children: [],
      placement: first.placement,
      size: { width: { mode: 'hug' }, height: { mode: 'hug' } },
    };
    for (const member of members) {
      const edited = draft.edit(member.id, opIndex);
      edited.placement = { kind: 'flex' };
    }
  }
  const parentEdit = draft.edit(parentId, opIndex);
  parentEdit.children = (parentEdit.children ?? []).filter(
    (id) => !sorted.includes(id),
  );
  parentEdit.children.splice(
    Math.min(insertIndex, parentEdit.children.length),
    0,
    group.id,
  );
  group.children = sorted;
  draft.add(group);
  return;
}

export function applyUngroup(
  draft: Draft,
  operation: OperationOf<'ungroup'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const group = draft.node(operation.nodeId, opIndex);
  if (group.type !== 'container' || group.variant === 'popup')
    throw new TransactionError(
      'Only groups and frames can be ungrouped',
      opIndex,
    );
  const parentId = draft.parents.get(group.id);
  if (parentId === undefined)
    throw new TransactionError('The screen root cannot be ungrouped', opIndex);
  assertUnlocked(draft, group.id, opIndex, ctx, 'ungroup');
  const parent = draft.node(parentId, opIndex);
  const children = [...(group.children ?? [])];
  for (const id of children) assertUnlocked(draft, id, opIndex, ctx, 'ungroup');
  const groupMode = layoutModeOf(group);
  const parentMode =
    parent.type === 'component' ? 'free' : layoutModeOf(parent);
  const origin =
    group.placement.kind === 'free'
      ? {
          x: group.placement.x + paddingOf(group),
          y: group.placement.y + paddingOf(group),
        }
      : undefined;
  const stacked =
    groupMode !== 'free' && parentMode === 'free'
      ? stackedPositions(
          group,
          children.map((id) => draft.node(id, opIndex)),
          ctx.resolver,
        )
      : undefined;
  const occupied = occupiedCells(draft, parentId, group.id);
  for (const id of children) {
    const child = draft.node(id, opIndex);
    const edited = draft.edit(id, opIndex);
    if (parentMode === 'free' && origin) {
      const local =
        child.placement.kind === 'free'
          ? child.placement
          : { x: stacked?.[id]?.x ?? 0, y: stacked?.[id]?.y ?? 0 };
      edited.placement = {
        ...(child.placement.kind === 'free' ? child.placement : {}),
        kind: 'free',
        x: local.x + origin.x,
        y: local.y + origin.y,
      };
      edited.size = convertPlacement({ node: child, target: parent }).size;
    } else {
      const converted = convertPlacement({
        node: child,
        target:
          parent.type === 'component'
            ? { ...parent, layout: { mode: 'free' } }
            : parent,
        occupied,
        resolver: ctx.resolver,
      });
      edited.placement = converted.placement;
      edited.size = converted.size;
      if (converted.placement.kind === 'grid')
        occupied.push(converted.placement);
    }
  }
  const parentEdit = draft.edit(parentId, opIndex);
  const index = parentEdit.children!.indexOf(group.id);
  parentEdit.children!.splice(index, 1, ...children);
  draft.delete(group.id);
  return;
}
