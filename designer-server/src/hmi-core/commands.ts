/**
 * Command / transaction layer. Every edit (canvas, Layers, property panel,
 * agent) is a list of structured operations applied atomically by
 * `applyTransaction`: either the whole transaction produces a valid document
 * or nothing changes and a TransactionError is thrown.
 *
 * The function is pure. Unchanged nodes keep their object identity (copy on
 * write), so undo snapshots and memoized renderers stay cheap.
 */
import {
  ancestorsOf,
  buildParentIndex,
  formatIssues,
  isDescendant,
  isEffectivelyLocked,
  layoutModeOf,
  newId,
  subtreeIds,
  validateDocument,
  type ParentIndex,
} from './document';
import { absoluteContentOrigin, absolutePosition, convertPlacement, fixedSizeOf, nextFreeGridCell, paddingOf, stackedPositions, type Rect } from './layout';
import type {
  Binding,
  ComponentRef,
  ComponentResolver,
  ContainerLayout,
  DocNode,
  GridPlacement,
  Issue,
  JsonValue,
  NodeAction,
  NodeId,
  Placement,
  ScreenDocument,
  ScreenMeta,
} from './types';

export type Operation =
  | { op: 'insert'; parentId: NodeId; index?: number; rootId: NodeId; nodes: Record<NodeId, DocNode> }
  | { op: 'remove'; nodeId: NodeId }
  | { op: 'update'; nodeId: NodeId; set?: Record<string, JsonValue>; unset?: string[] }
  | { op: 'move'; nodeId: NodeId; parentId: NodeId; index?: number; placement?: Placement; rect?: Rect; targetOrigin?: { x: number; y: number } }
  | { op: 'setLayout'; nodeId: NodeId; layout: ContainerLayout; childRects?: Record<NodeId, Rect>; origin?: { x: number; y: number } }
  | { op: 'group'; nodeIds: NodeId[]; groupId: NodeId; name?: string }
  | { op: 'ungroup'; nodeId: NodeId }
  | { op: 'duplicate'; nodeId: NodeId; idMap?: Record<NodeId, NodeId>; offset?: { x: number; y: number } }
  | { op: 'bind'; nodeId: NodeId; target: string; binding: Binding }
  | { op: 'unbind'; nodeId: NodeId; target: string }
  | { op: 'setActions'; nodeId: NodeId; actions: NodeAction[] }
  | { op: 'setComponent'; nodeId: NodeId; component: ComponentRef }
  | { op: 'updateScreen'; set: Partial<Pick<ScreenMeta, 'background' | 'theme'>> };

export const OPERATION_TYPES = ['insert', 'remove', 'update', 'move', 'setLayout', 'group', 'ungroup', 'duplicate', 'bind', 'unbind', 'setActions', 'setComponent', 'updateScreen'] as const;

export class TransactionError extends Error {
  constructor(
    message: string,
    readonly opIndex: number | null,
    readonly issues: Issue[] = [],
  ) {
    super(message);
    this.name = 'TransactionError';
  }
}

export interface TransactionContext {
  resolver?: ComponentResolver;
  newId?: () => string;
  /** Permits edits of locked nodes (never used by canvas, Layers or agent). */
  ignoreLocks?: boolean;
  /** Skip the final whole-document validation (only for trusted bulk conversions). */
  skipValidation?: boolean;
}

export interface TransactionResult {
  doc: ScreenDocument;
  /** Nodes created, modified or removed. */
  changed: Set<NodeId>;
  created: NodeId[];
  removed: NodeId[];
  /** Human-readable notes about layout conversions. */
  notes: string[];
}

const UPDATE_PATH_RE =
  /^(name|visible|locked|overflow|slot|variant|size|placement|size\.(width|height|minWidth|maxWidth|minHeight|maxHeight)|placement\.(x|y|rotation|z|grow|alignSelf|column|row|columnSpan|rowSpan)|layout\.(gap|padding|align|justify|wrap|direction|columns|rows)|responsive\.(md|sm)|(props|style|meta)\.[a-zA-Z_][a-zA-Z0-9_]{0,59})$/;

const baseIssueCache = new WeakMap<ScreenDocument, Set<string>>();

function issueKey(issue: Issue): string {
  return `${issue.path}|${issue.message}`;
}

class Draft {
  nodes: Record<NodeId, DocNode>;
  screen: ScreenMeta;
  private copied = new Set<NodeId>();
  private parentsCache: ParentIndex | null = null;
  changed = new Set<NodeId>();
  created: NodeId[] = [];
  removed: NodeId[] = [];
  notes: string[] = [];

  constructor(readonly base: ScreenDocument) {
    this.nodes = { ...base.nodes };
    this.screen = base.screen;
  }

  get parents(): ParentIndex {
    if (!this.parentsCache) this.parentsCache = buildParentIndex(this.nodes);
    return this.parentsCache;
  }

  invalidate() {
    this.parentsCache = null;
  }

  node(id: NodeId, opIndex: number): DocNode {
    const node = this.nodes[id];
    if (!node) throw new TransactionError(`Node "${id}" does not exist`, opIndex);
    return node;
  }

  /** Mutable copy of a node, created once per transaction. */
  edit(id: NodeId, opIndex: number): DocNode {
    const node = this.node(id, opIndex);
    this.changed.add(id);
    if (this.copied.has(id)) return node;
    const copy: DocNode = { ...node, children: node.children ? [...node.children] : node.children };
    this.nodes[id] = copy;
    this.copied.add(id);
    return copy;
  }

  add(node: DocNode) {
    this.nodes[node.id] = node;
    this.copied.add(node.id);
    this.changed.add(node.id);
    this.created.push(node.id);
    this.invalidate();
  }

  delete(id: NodeId) {
    delete this.nodes[id];
    this.changed.add(id);
    this.removed.push(id);
    this.invalidate();
  }
}

function assertUnlocked(draft: Draft, id: NodeId, opIndex: number, ctx: TransactionContext, what = 'edit') {
  if (ctx.ignoreLocks) return;
  if (isEffectivelyLocked(draft.nodes, id, draft.parents))
    throw new TransactionError(`"${draft.nodes[id]?.name ?? id}" is locked; unlock it before you ${what} it`, opIndex);
}

function assertContainerLike(draft: Draft, id: NodeId, opIndex: number, ctx: TransactionContext) {
  const node = draft.node(id, opIndex);
  if (node.type === 'container') return;
  const manifest = node.component && ctx.resolver?.(node.component)?.source.manifest;
  if (!manifest?.slots?.length) throw new TransactionError(`"${node.name}" cannot contain other nodes`, opIndex);
}

function clampIndex(index: number | undefined, length: number): number {
  if (index === undefined || !Number.isInteger(index) || index < 0 || index > length) return length;
  return index;
}

function setPath(target: Record<string, unknown>, path: string[], value: unknown) {
  if (path.length === 1) {
    if (value === undefined) delete target[path[0]];
    else target[path[0]] = value;
    return;
  }
  const [head, ...rest] = path;
  const current = target[head];
  const next = current && typeof current === 'object' && !Array.isArray(current) ? { ...(current as Record<string, unknown>) } : {};
  setPath(next, rest, value);
  target[head] = next;
}

function occupiedCells(draft: Draft, parentId: NodeId, except: NodeId): GridPlacement[] {
  return (draft.nodes[parentId]?.children ?? [])
    .filter((id) => id !== except)
    .map((id) => draft.nodes[id]?.placement)
    .filter((placement): placement is GridPlacement => placement?.kind === 'grid');
}

function detach(draft: Draft, id: NodeId, opIndex: number): { parentId: NodeId; index: number } {
  const parentId = draft.parents.get(id);
  if (parentId === undefined) throw new TransactionError('The screen root cannot be moved or removed', opIndex);
  const parent = draft.edit(parentId, opIndex);
  const index = parent.children!.indexOf(id);
  parent.children!.splice(index, 1);
  draft.invalidate();
  return { parentId, index };
}

function attach(draft: Draft, id: NodeId, parentId: NodeId, index: number | undefined, opIndex: number) {
  const parent = draft.edit(parentId, opIndex);
  parent.children = parent.children ?? [];
  parent.children.splice(clampIndex(index, parent.children.length), 0, id);
  draft.invalidate();
}

function applyOne(draft: Draft, operation: Operation, opIndex: number, ctx: TransactionContext) {
  const makeId = ctx.newId ?? newId;
  switch (operation.op) {
    case 'insert': {
      const parent = draft.node(operation.parentId, opIndex);
      assertUnlocked(draft, parent.id, opIndex, ctx, 'insert into');
      assertContainerLike(draft, parent.id, opIndex, ctx);
      const incoming = operation.nodes ?? {};
      const root = incoming[operation.rootId];
      if (!root) throw new TransactionError('Inserted subtree has no root node', opIndex);
      for (const [id, node] of Object.entries(incoming)) {
        if (draft.nodes[id]) throw new TransactionError(`Node id "${id}" already exists`, opIndex);
        if (!node || node.id !== id) throw new TransactionError('Inserted node key and id differ', opIndex);
      }
      for (const node of Object.values(incoming)) draft.add(structuredClone(node));
      // Placements are normalized to the parent's layout, so callers (and the
      // agent) need not know the conversion rules.
      const inserted = draft.nodes[operation.rootId];
      const mode = parent.type === 'component' ? 'free' : layoutModeOf(parent);
      if (inserted.placement?.kind !== mode) {
        const converted = convertPlacement({ node: inserted, target: parent.type === 'component' ? { ...parent, layout: { mode: 'free' } } : parent, occupied: occupiedCells(draft, parent.id, inserted.id), resolver: ctx.resolver });
        inserted.placement = converted.placement;
        inserted.size = converted.size;
      }
      attach(draft, operation.rootId, parent.id, operation.index, opIndex);
      return;
    }
    case 'remove': {
      const node = draft.node(operation.nodeId, opIndex);
      assertUnlocked(draft, node.id, opIndex, ctx, 'delete');
      const ids = subtreeIds(draft.nodes, node.id);
      for (const id of ids) {
        if (!ctx.ignoreLocks && draft.nodes[id]?.locked) throw new TransactionError(`"${draft.nodes[id].name}" inside the selection is locked`, opIndex);
      }
      detach(draft, node.id, opIndex);
      for (const id of ids) draft.delete(id);
      return;
    }
    case 'update': {
      const current = draft.node(operation.nodeId, opIndex);
      const set = operation.set ?? {};
      const unset = operation.unset ?? [];
      const keys = [...Object.keys(set), ...unset];
      if (keys.length === 0) return;
      for (const key of keys) if (!UPDATE_PATH_RE.test(key)) throw new TransactionError(`Field "${key}" cannot be updated`, opIndex);
      const onlyLockChange = keys.every((key) => key === 'locked');
      if (!onlyLockChange) assertUnlocked(draft, current.id, opIndex, ctx);
      else if (!ctx.ignoreLocks && ancestorsOf(current.id, draft.parents).some((id) => draft.nodes[id]?.locked))
        throw new TransactionError(`"${current.name}" is inside a locked group`, opIndex);
      if (keys.some((key) => key === 'variant') && current.type !== 'container') throw new TransactionError('Only containers have a variant', opIndex);
      if (keys.some((key) => key.startsWith('layout.')) && current.type !== 'container') throw new TransactionError('Only containers have a layout', opIndex);
      if (Object.prototype.hasOwnProperty.call(set, 'placement')) {
        const next = set.placement as unknown as Placement;
        if (!next || next.kind !== current.placement.kind) throw new TransactionError('Placement kind cannot change with update; use move or setLayout', opIndex);
      }
      const node = draft.edit(current.id, opIndex) as unknown as Record<string, unknown>;
      for (const [key, value] of Object.entries(set)) setPath(node, key.split('.'), structuredClone(value));
      for (const key of unset) setPath(node, key.split('.'), undefined);
      return;
    }
    case 'move': {
      const node = draft.node(operation.nodeId, opIndex);
      const target = draft.node(operation.parentId, opIndex);
      assertUnlocked(draft, node.id, opIndex, ctx, 'move');
      assertUnlocked(draft, target.id, opIndex, ctx, 'move into');
      if (target.id === node.id || isDescendant(draft.nodes, node.id, target.id)) throw new TransactionError('A node cannot be moved into itself', opIndex);
      assertContainerLike(draft, target.id, opIndex, ctx);
      if (node.type === 'container' && node.variant === 'popup' && target.id !== draft.base.rootId)
        throw new TransactionError('Popups must stay direct children of the screen', opIndex);
      const sourceParentId = draft.parents.get(node.id);
      if (sourceParentId === undefined) throw new TransactionError('The screen root cannot be moved', opIndex);
      assertUnlocked(draft, sourceParentId, opIndex, ctx, 'move out of');
      const sameParent = sourceParentId === target.id;
      const rect =
        operation.rect ??
        (() => {
          const position = absolutePosition(draft.nodes, node.id, draft.parents);
          return position ? { ...position, width: fixedSizeOf(node, 'width', 100), height: fixedSizeOf(node, 'height', 100) } : undefined;
        })();
      if (operation.placement && operation.placement.kind !== (target.type === 'component' ? 'free' : layoutModeOf(target)))
        throw new TransactionError('Requested placement does not match the target layout', opIndex);
      const { index: oldIndex } = detach(draft, node.id, opIndex);
      let index = operation.index;
      // Index is interpreted in the parent's children list *before* the move.
      if (sameParent && index !== undefined && index > oldIndex) index -= 1;
      const targetOrigin = operation.targetOrigin ?? absoluteContentOrigin(draft.nodes, target.id, draft.parents);
      if (!sameParent || operation.placement) {
        const converted = sameParent && operation.placement
          ? { placement: operation.placement, size: node.size, notes: [] as string[] }
          : convertPlacement({
              node,
              target: target.type === 'component' ? { ...target, layout: { mode: 'free' } } : target,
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
    case 'setLayout': {
      const node = draft.node(operation.nodeId, opIndex);
      if (node.type !== 'container') throw new TransactionError('Only containers have a layout', opIndex);
      assertUnlocked(draft, node.id, opIndex, ctx);
      const fromMode = layoutModeOf(node);
      const edited = draft.edit(node.id, opIndex);
      edited.layout = structuredClone(operation.layout);
      const toMode = operation.layout.mode;
      const children = (node.children ?? []).map((id) => draft.node(id, opIndex));
      const stacked = fromMode !== 'free' && toMode === 'free' && !operation.childRects ? stackedPositions(node, children, ctx.resolver) : undefined;
      const origin = operation.origin ?? absoluteContentOrigin(draft.nodes, node.id, draft.parents);
      const occupied: GridPlacement[] = [];
      for (const child of children) {
        if (fromMode === toMode && toMode !== 'grid') continue;
        if (fromMode === toMode && child.placement.kind === 'grid') {
          occupied.push(child.placement);
          continue;
        }
        const childEdit = draft.edit(child.id, opIndex);
        if (stacked) {
          const converted = convertPlacement({ node: child, target: edited, resolver: ctx.resolver });
          childEdit.size = converted.size;
          childEdit.placement = { kind: 'free', x: stacked[child.id].x, y: stacked[child.id].y };
          continue;
        }
        const converted = convertPlacement({
          node: child,
          target: edited,
          rect: operation.childRects?.[child.id],
          targetOrigin: origin ? { x: origin.x - paddingOf(node) + (operation.layout.padding ?? 0), y: origin.y - paddingOf(node) + (operation.layout.padding ?? 0) } : undefined,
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
    case 'group': {
      const ids = [...new Set(operation.nodeIds)];
      if (ids.length === 0) throw new TransactionError('Nothing to group', opIndex);
      if (draft.nodes[operation.groupId]) throw new TransactionError(`Node id "${operation.groupId}" already exists`, opIndex);
      const parentIds = new Set(ids.map((id) => draft.parents.get(id)));
      if (parentIds.size !== 1 || parentIds.has(undefined)) throw new TransactionError('Only siblings can be grouped', opIndex);
      const parentId = [...parentIds][0] as NodeId;
      const parent = draft.node(parentId, opIndex);
      assertUnlocked(draft, parentId, opIndex, ctx, 'group inside');
      for (const id of ids) {
        assertUnlocked(draft, id, opIndex, ctx, 'group');
        const member = draft.node(id, opIndex);
        if (member.type === 'container' && member.variant === 'popup') throw new TransactionError('Popups cannot be grouped', opIndex);
      }
      const order = parent.children ?? [];
      const sorted = ids.sort((a, b) => order.indexOf(a) - order.indexOf(b));
      const insertIndex = order.indexOf(sorted[0]);
      const mode = parent.type === 'component' ? 'free' : layoutModeOf(parent);
      const members = sorted.map((id) => draft.node(id, opIndex));
      let group: DocNode;
      if (mode === 'free') {
        const boxes = members.map((member) => {
          const placement = member.placement.kind === 'free' ? member.placement : { x: 0, y: 0 };
          return { x: placement.x, y: placement.y, w: fixedSizeOf(member, 'width', 100), h: fixedSizeOf(member, 'height', 100) };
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
          size: { width: { mode: 'fixed', value: Math.max(1, maxX - minX) }, height: { mode: 'fixed', value: Math.max(1, maxY - minY) } },
        };
        members.forEach((member, index) => {
          const edited = draft.edit(member.id, opIndex);
          edited.placement = { ...(member.placement.kind === 'free' ? member.placement : {}), kind: 'free', x: boxes[index].x - minX, y: boxes[index].y - minY };
          edited.size = convertPlacement({ node: member, target: group }).size;
        });
      } else {
        const direction = parent.layout?.mode === 'flex' ? parent.layout.direction : 'row';
        const first = members[0];
        group = {
          id: operation.groupId,
          name: operation.name ?? 'Group',
          type: 'container',
          layout: { mode: 'flex', direction, gap: parent.layout && parent.layout.mode !== 'free' ? (parent.layout.gap ?? 0) : 0 },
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
      parentEdit.children = (parentEdit.children ?? []).filter((id) => !sorted.includes(id));
      parentEdit.children.splice(Math.min(insertIndex, parentEdit.children.length), 0, group.id);
      group.children = sorted;
      draft.add(group);
      return;
    }
    case 'ungroup': {
      const group = draft.node(operation.nodeId, opIndex);
      if (group.type !== 'container' || group.variant === 'popup') throw new TransactionError('Only groups and frames can be ungrouped', opIndex);
      const parentId = draft.parents.get(group.id);
      if (parentId === undefined) throw new TransactionError('The screen root cannot be ungrouped', opIndex);
      assertUnlocked(draft, group.id, opIndex, ctx, 'ungroup');
      const parent = draft.node(parentId, opIndex);
      const children = [...(group.children ?? [])];
      for (const id of children) assertUnlocked(draft, id, opIndex, ctx, 'ungroup');
      const groupMode = layoutModeOf(group);
      const parentMode = parent.type === 'component' ? 'free' : layoutModeOf(parent);
      const origin = group.placement.kind === 'free' ? { x: group.placement.x + paddingOf(group), y: group.placement.y + paddingOf(group) } : undefined;
      const stacked = groupMode !== 'free' && parentMode === 'free' ? stackedPositions(group, children.map((id) => draft.node(id, opIndex)), ctx.resolver) : undefined;
      const occupied = occupiedCells(draft, parentId, group.id);
      for (const id of children) {
        const child = draft.node(id, opIndex);
        const edited = draft.edit(id, opIndex);
        if (parentMode === 'free' && origin) {
          const local = child.placement.kind === 'free' ? child.placement : { x: stacked?.[id]?.x ?? 0, y: stacked?.[id]?.y ?? 0 };
          edited.placement = { ...(child.placement.kind === 'free' ? child.placement : {}), kind: 'free', x: local.x + origin.x, y: local.y + origin.y };
          edited.size = convertPlacement({ node: child, target: parent }).size;
        } else {
          const converted = convertPlacement({ node: child, target: parent.type === 'component' ? { ...parent, layout: { mode: 'free' } } : parent, occupied, resolver: ctx.resolver });
          edited.placement = converted.placement;
          edited.size = converted.size;
          if (converted.placement.kind === 'grid') occupied.push(converted.placement);
        }
      }
      const parentEdit = draft.edit(parentId, opIndex);
      const index = parentEdit.children!.indexOf(group.id);
      parentEdit.children!.splice(index, 1, ...children);
      draft.delete(group.id);
      return;
    }
    case 'duplicate': {
      const source = draft.node(operation.nodeId, opIndex);
      const parentId = draft.parents.get(source.id);
      if (parentId === undefined) throw new TransactionError('The screen root cannot be duplicated', opIndex);
      assertUnlocked(draft, parentId, opIndex, ctx, 'duplicate into');
      const ids = subtreeIds(draft.nodes, source.id);
      const idMap: Record<NodeId, NodeId> = {};
      for (const id of ids) {
        const mapped = operation.idMap?.[id] ?? makeId();
        if (draft.nodes[mapped] || Object.values(idMap).includes(mapped)) throw new TransactionError(`Node id "${mapped}" already exists`, opIndex);
        idMap[id] = mapped;
      }
      for (const id of ids) {
        const original = draft.nodes[id];
        const copy: DocNode = structuredClone(original);
        copy.id = idMap[id];
        delete copy.locked;
        if (copy.children) copy.children = copy.children.map((child) => idMap[child]);
        if (copy.actions) {
          copy.actions = copy.actions.map((action) => ({
            ...action,
            id: makeId(),
            target: action.target && idMap[action.target] ? idMap[action.target] : action.target,
          }));
        }
        if (id === source.id) {
          copy.name = `${original.name} copy`;
          if (copy.placement.kind === 'free') {
            const offset = operation.offset ?? { x: 16, y: 16 };
            copy.placement = { ...copy.placement, x: copy.placement.x + offset.x, y: copy.placement.y + offset.y };
          } else if (copy.placement.kind === 'grid') {
            const parent = draft.node(parentId, opIndex);
            if (parent.layout?.mode === 'grid') copy.placement = nextFreeGridCell(parent.layout, occupiedCells(draft, parentId, ''), copy.placement);
          }
        }
        draft.add(copy);
      }
      const parent = draft.edit(parentId, opIndex);
      parent.children!.splice(parent.children!.indexOf(source.id) + 1, 0, idMap[source.id]);
      draft.invalidate();
      return;
    }
    case 'bind': {
      draft.node(operation.nodeId, opIndex);
      assertUnlocked(draft, operation.nodeId, opIndex, ctx, 'bind');
      if (typeof operation.target !== 'string' || !/^(style\.)?[a-zA-Z_][a-zA-Z0-9_]{0,59}$/.test(operation.target))
        throw new TransactionError('Invalid binding target', opIndex);
      const edited = draft.edit(operation.nodeId, opIndex);
      edited.bindings = { ...(edited.bindings ?? {}), [operation.target]: structuredClone(operation.binding) };
      return;
    }
    case 'unbind': {
      draft.node(operation.nodeId, opIndex);
      assertUnlocked(draft, operation.nodeId, opIndex, ctx, 'unbind');
      const edited = draft.edit(operation.nodeId, opIndex);
      if (!edited.bindings?.[operation.target]) return;
      const next = { ...edited.bindings };
      delete next[operation.target];
      edited.bindings = Object.keys(next).length ? next : undefined;
      return;
    }
    case 'setActions': {
      draft.node(operation.nodeId, opIndex);
      assertUnlocked(draft, operation.nodeId, opIndex, ctx);
      const edited = draft.edit(operation.nodeId, opIndex);
      edited.actions = operation.actions.length ? structuredClone(operation.actions) : undefined;
      return;
    }
    case 'setComponent': {
      const node = draft.node(operation.nodeId, opIndex);
      if (node.type !== 'component') throw new TransactionError('Only component instances have a component reference', opIndex);
      assertUnlocked(draft, node.id, opIndex, ctx);
      const edited = draft.edit(node.id, opIndex);
      edited.component = { id: operation.component.id, version: operation.component.version };
      return;
    }
    case 'updateScreen': {
      const allowed = ['background', 'theme'];
      for (const key of Object.keys(operation.set ?? {})) if (!allowed.includes(key)) throw new TransactionError(`Screen field "${key}" cannot be changed here`, opIndex);
      draft.screen = { ...draft.screen, ...structuredClone(operation.set) };
      return;
    }
    default:
      throw new TransactionError(`Unknown operation "${(operation as { op?: string }).op}"`, opIndex);
  }
}

/**
 * Applies operations atomically. Throws TransactionError when an operation
 * is invalid or the resulting document has new validation errors.
 */
export function applyTransaction(doc: ScreenDocument, operations: readonly Operation[], ctx: TransactionContext = {}): TransactionResult {
  if (!Array.isArray(operations)) throw new TransactionError('Operations must be an array', null);
  const draft = new Draft(doc);
  operations.forEach((operation, index) => {
    if (!operation || typeof operation !== 'object') throw new TransactionError('Invalid operation', index);
    try {
      applyOne(draft, operation, index, ctx);
    } catch (error) {
      if (error instanceof TransactionError) throw error;
      throw new TransactionError(error instanceof Error ? error.message : 'Operation failed', index);
    }
  });
  const next: ScreenDocument = { ...doc, screen: draft.screen, nodes: draft.nodes };
  if (!ctx.skipValidation) {
    let before = baseIssueCache.get(doc);
    if (!before) {
      before = new Set(validateDocument(doc, { resolver: ctx.resolver }).filter((issue) => issue.severity === 'error').map(issueKey));
      baseIssueCache.set(doc, before);
    }
    const issues = validateDocument(next, { resolver: ctx.resolver });
    const introduced = issues.filter((issue) => issue.severity === 'error' && !before!.has(issueKey(issue)));
    if (introduced.length) throw new TransactionError(`Invalid result: ${formatIssues(introduced, 5)}`, null, introduced);
    baseIssueCache.set(next, new Set(issues.filter((issue) => issue.severity === 'error').map(issueKey)));
  }
  return { doc: next, changed: draft.changed, created: draft.created, removed: draft.removed, notes: draft.notes };
}

/** Node ids an operation reads or writes (for conflict detection). */
export function touchedNodes(operation: Operation): NodeId[] {
  switch (operation.op) {
    case 'insert':
      return [operation.parentId];
    case 'move':
      return [operation.nodeId, operation.parentId];
    case 'group':
      return operation.nodeIds;
    case 'updateScreen':
      return [];
    default:
      return [operation.nodeId];
  }
}

export interface RebaseConflict {
  index: number;
  operation: Operation;
  reason: string;
}

export interface RebaseResult {
  doc: ScreenDocument;
  applied: Operation[];
  conflicts: RebaseConflict[];
  notes: string[];
}

function sameNode(a: DocNode | undefined, b: DocNode | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Re-applies operations generated against `base` on top of `current`.
 * An operation conflicts when it touches a node that changed between `base`
 * and `current`, or when it no longer applies; conflicting operations are
 * skipped and reported, the others are applied.
 */
export function rebaseOperations(base: ScreenDocument, current: ScreenDocument, operations: readonly Operation[], ctx: TransactionContext = {}): RebaseResult {
  const changedSinceBase = (id: NodeId) => !sameNode(base.nodes[id], current.nodes[id]);
  let doc = current;
  const applied: Operation[] = [];
  const conflicts: RebaseConflict[] = [];
  const notes: string[] = [];
  const skippedCreated = new Set<NodeId>();
  operations.forEach((operation, index) => {
    const touched = touchedNodes(operation);
    const dependsOnSkipped = touched.find((id) => skippedCreated.has(id));
    if (dependsOnSkipped) {
      conflicts.push({ index, operation, reason: `Depends on a skipped change (${dependsOnSkipped})` });
      if (operation.op === 'insert') Object.keys(operation.nodes).forEach((id) => skippedCreated.add(id));
      return;
    }
    const changed = touched.find((id) => base.nodes[id] !== undefined && changedSinceBase(id));
    const screenChanged = operation.op === 'updateScreen' && JSON.stringify(base.screen) !== JSON.stringify(current.screen);
    if (changed || screenChanged) {
      conflicts.push({ index, operation, reason: screenChanged ? 'Screen settings changed meanwhile' : `"${current.nodes[changed!]?.name ?? changed}" was changed meanwhile` });
      if (operation.op === 'insert') Object.keys(operation.nodes).forEach((id) => skippedCreated.add(id));
      if (operation.op === 'group') skippedCreated.add(operation.groupId);
      return;
    }
    try {
      const result = applyTransaction(doc, [operation], ctx);
      doc = result.doc;
      applied.push(operation);
      notes.push(...result.notes);
    } catch (error) {
      conflicts.push({ index, operation, reason: error instanceof Error ? error.message : 'Cannot be applied' });
      if (operation.op === 'insert') Object.keys(operation.nodes).forEach((id) => skippedCreated.add(id));
      if (operation.op === 'group') skippedCreated.add(operation.groupId);
    }
  });
  return { doc, applied, conflicts, notes };
}

/** Summary used to decide whether a transaction needs explicit confirmation. */
export interface RiskSummary {
  removedNodes: number;
  writeBindings: number;
  writeActions: number;
  componentChanges: number;
  risky: boolean;
}

export function assessRisk(before: ScreenDocument, after: ScreenDocument, operations: readonly Operation[]): RiskSummary {
  const removedNodes = Object.keys(before.nodes).filter((id) => !after.nodes[id]).length;
  let writeBindings = 0;
  let writeActions = 0;
  let componentChanges = 0;
  for (const operation of operations) {
    if (operation.op === 'bind' && operation.binding?.mode !== 'read') writeBindings += 1;
    if (operation.op === 'setActions') writeActions += operation.actions.filter((action) => action.type === 'writeTag').length;
    if (operation.op === 'setComponent') componentChanges += 1;
    if (operation.op === 'insert') {
      for (const node of Object.values(operation.nodes)) {
        writeBindings += Object.values(node.bindings ?? {}).filter((binding) => binding.mode !== 'read').length;
        writeActions += (node.actions ?? []).filter((action) => action.type === 'writeTag').length;
      }
    }
  }
  return { removedNodes, writeBindings, writeActions, componentChanges, risky: removedNodes > 5 || writeBindings > 0 || writeActions > 0 || componentChanges > 5 };
}
