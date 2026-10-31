/** Tree operations of applyTransaction: insert, remove, move and duplicate. */
import {
  assertContainerLike,
  assertUnlocked,
  attach,
  detach,
  Draft,
  occupiedCells,
  TransactionError,
} from './commands-draft';
import type { OperationOf, TransactionContext } from './commands';
import { layoutModeOf, subtreeIds, isDescendant, newId } from './document';
import {
  convertPlacement,
  absolutePosition,
  fixedSizeOf,
  absoluteContentOrigin,
  nextFreeGridCell,
} from './layout';
import type { DocNode, NodeId } from './types';

export function applyInsert(
  draft: Draft,
  operation: OperationOf<'insert'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const parent = draft.node(operation.parentId, opIndex);
  assertUnlocked(draft, parent.id, opIndex, ctx, 'insert into');
  assertContainerLike(draft, parent.id, opIndex, ctx);
  const incoming = operation.nodes ?? {};
  const root = incoming[operation.rootId];
  if (!root)
    throw new TransactionError('Inserted subtree has no root node', opIndex);
  for (const [id, node] of Object.entries(incoming)) {
    if (draft.nodes[id])
      throw new TransactionError(`Node id "${id}" already exists`, opIndex);
    if (!node || node.id !== id)
      throw new TransactionError('Inserted node key and id differ', opIndex);
  }
  for (const node of Object.values(incoming)) draft.add(structuredClone(node));
  const inserted = draft.nodes[operation.rootId];
  const mode = parent.type === 'component' ? 'free' : layoutModeOf(parent);
  if (inserted.placement?.kind !== mode) {
    const converted = convertPlacement({
      node: inserted,
      target:
        parent.type === 'component'
          ? { ...parent, layout: { mode: 'free' } }
          : parent,
      occupied: occupiedCells(draft, parent.id, inserted.id),
      resolver: ctx.resolver,
    });
    inserted.placement = converted.placement;
    inserted.size = converted.size;
  }
  attach(draft, operation.rootId, parent.id, operation.index, opIndex);
  return;
}

export function applyRemove(
  draft: Draft,
  operation: OperationOf<'remove'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const node = draft.node(operation.nodeId, opIndex);
  assertUnlocked(draft, node.id, opIndex, ctx, 'delete');
  const ids = subtreeIds(draft.nodes, node.id);
  for (const id of ids) {
    if (!ctx.ignoreLocks && draft.nodes[id]?.locked)
      throw new TransactionError(
        `"${draft.nodes[id].name}" inside the selection is locked`,
        opIndex,
      );
  }
  detach(draft, node.id, opIndex);
  for (const id of ids) draft.delete(id);
  return;
}

export function applyMove(
  draft: Draft,
  operation: OperationOf<'move'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const node = draft.node(operation.nodeId, opIndex);
  const target = draft.node(operation.parentId, opIndex);
  assertUnlocked(draft, node.id, opIndex, ctx, 'move');
  assertUnlocked(draft, target.id, opIndex, ctx, 'move into');
  if (target.id === node.id || isDescendant(draft.nodes, node.id, target.id))
    throw new TransactionError('A node cannot be moved into itself', opIndex);
  assertContainerLike(draft, target.id, opIndex, ctx);
  if (
    node.type === 'container' &&
    node.variant === 'popup' &&
    target.id !== draft.base.rootId
  )
    throw new TransactionError(
      'Popups must stay direct children of the screen',
      opIndex,
    );
  const sourceParentId = draft.parents.get(node.id);
  if (sourceParentId === undefined)
    throw new TransactionError('The screen root cannot be moved', opIndex);
  assertUnlocked(draft, sourceParentId, opIndex, ctx, 'move out of');
  const sameParent = sourceParentId === target.id;
  const rect =
    operation.rect ??
    (() => {
      const position = absolutePosition(draft.nodes, node.id, draft.parents);
      return position
        ? {
            ...position,
            width: fixedSizeOf(node, 'width', 100),
            height: fixedSizeOf(node, 'height', 100),
          }
        : undefined;
    })();
  if (
    operation.placement &&
    operation.placement.kind !==
      (target.type === 'component' ? 'free' : layoutModeOf(target))
  )
    throw new TransactionError(
      'Requested placement does not match the target layout',
      opIndex,
    );
  const { index: oldIndex } = detach(draft, node.id, opIndex);
  let index = operation.index;
  if (sameParent && index !== undefined && index > oldIndex) index -= 1;
  const targetOrigin =
    operation.targetOrigin ??
    absoluteContentOrigin(draft.nodes, target.id, draft.parents);
  if (!sameParent || operation.placement) {
    const converted =
      sameParent && operation.placement
        ? {
            placement: operation.placement,
            size: node.size,
            notes: [] as string[],
          }
        : convertPlacement({
            node,
            target:
              target.type === 'component'
                ? { ...target, layout: { mode: 'free' } }
                : target,
            rect,
            targetOrigin,
            occupied: occupiedCells(draft, target.id, node.id),
            requested: operation.placement,
            resolver: ctx.resolver,
          });
    const edited = draft.edit(node.id, opIndex);
    edited.placement = converted.placement;
    edited.size = converted.size;
    if (target.type !== 'component') delete edited.slot;
    draft.notes.push(...converted.notes);
  }
  attach(draft, node.id, target.id, index, opIndex);
  return;
}

export function applyDuplicate(
  draft: Draft,
  operation: OperationOf<'duplicate'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const makeId = ctx.newId ?? newId;
  const source = draft.node(operation.nodeId, opIndex);
  const parentId = draft.parents.get(source.id);
  if (parentId === undefined)
    throw new TransactionError('The screen root cannot be duplicated', opIndex);
  assertUnlocked(draft, parentId, opIndex, ctx, 'duplicate into');
  const ids = subtreeIds(draft.nodes, source.id);
  const idMap: Record<NodeId, NodeId> = {};
  for (const id of ids) {
    const mapped = operation.idMap?.[id] ?? makeId();
    if (draft.nodes[mapped] || Object.values(idMap).includes(mapped))
      throw new TransactionError(`Node id "${mapped}" already exists`, opIndex);
    idMap[id] = mapped;
  }
  for (const id of ids) {
    const original = draft.nodes[id];
    const copy: DocNode = structuredClone(original);
    copy.id = idMap[id];
    delete copy.locked;
    if (copy.children)
      copy.children = copy.children.map((child) => idMap[child]);
    if (copy.actions) {
      copy.actions = copy.actions.map((action) => ({
        ...action,
        id: makeId(),
        target:
          action.target && idMap[action.target]
            ? idMap[action.target]
            : action.target,
      }));
    }
    if (id === source.id) {
      copy.name = `${original.name} copy`;
      if (copy.placement.kind === 'free') {
        const offset = operation.offset ?? { x: 16, y: 16 };
        copy.placement = {
          ...copy.placement,
          x: copy.placement.x + offset.x,
          y: copy.placement.y + offset.y,
        };
      } else if (copy.placement.kind === 'grid') {
        const parent = draft.node(parentId, opIndex);
        if (parent.layout?.mode === 'grid')
          copy.placement = nextFreeGridCell(
            parent.layout,
            occupiedCells(draft, parentId, ''),
            copy.placement,
          );
      }
    }
    draft.add(copy);
  }
  const parent = draft.edit(parentId, opIndex);
  parent.children!.splice(
    parent.children!.indexOf(source.id) + 1,
    0,
    idMap[source.id],
  );
  draft.invalidate();
  return;
}
