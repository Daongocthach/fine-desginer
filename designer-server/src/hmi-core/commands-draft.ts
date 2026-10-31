import type { TransactionContext } from './commands';
import {
  type ParentIndex,
  buildParentIndex,
  isEffectivelyLocked,
} from './document';
import type {
  DocNode,
  Issue,
  ScreenMeta,
  ScreenDocument,
  NodeId,
  GridPlacement,
} from './types';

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

export class Draft {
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
    if (!node)
      throw new TransactionError(`Node "${id}" does not exist`, opIndex);
    return node;
  }

  /** Mutable copy of a node, created once per transaction. */
  edit(id: NodeId, opIndex: number): DocNode {
    const node = this.node(id, opIndex);
    this.changed.add(id);
    if (this.copied.has(id)) return node;
    const copy: DocNode = {
      ...node,
      children: node.children ? [...node.children] : node.children,
    };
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

export function assertUnlocked(
  draft: Draft,
  id: NodeId,
  opIndex: number,
  ctx: TransactionContext,
  what = 'edit',
) {
  if (ctx.ignoreLocks) return;
  if (isEffectivelyLocked(draft.nodes, id, draft.parents))
    throw new TransactionError(
      `"${draft.nodes[id]?.name ?? id}" is locked; unlock it before you ${what} it`,
      opIndex,
    );
}
export function assertContainerLike(
  draft: Draft,
  id: NodeId,
  opIndex: number,
  ctx: TransactionContext,
) {
  const node = draft.node(id, opIndex);
  if (node.type === 'container') return;
  const manifest =
    node.component && ctx.resolver?.(node.component)?.source.manifest;
  if (!manifest?.slots?.length)
    throw new TransactionError(
      `"${node.name}" cannot contain other nodes`,
      opIndex,
    );
}
function clampIndex(index: number | undefined, length: number): number {
  if (
    index === undefined ||
    !Number.isInteger(index) ||
    index < 0 ||
    index > length
  )
    return length;
  return index;
}
export function setPath(
  target: Record<string, unknown>,
  path: string[],
  value: unknown,
) {
  if (path.length === 1) {
    if (value === undefined) delete target[path[0]];
    else target[path[0]] = value;
    return;
  }
  const [head, ...rest] = path;
  const current = target[head];
  const next =
    current && typeof current === 'object' && !Array.isArray(current)
      ? { ...(current as Record<string, unknown>) }
      : {};
  setPath(next, rest, value);
  target[head] = next;
}
export function occupiedCells(
  draft: Draft,
  parentId: NodeId,
  except: NodeId,
): GridPlacement[] {
  return (draft.nodes[parentId]?.children ?? [])
    .filter((id) => id !== except)
    .map((id) => draft.nodes[id]?.placement)
    .filter(
      (placement): placement is GridPlacement => placement?.kind === 'grid',
    );
}
export function detach(
  draft: Draft,
  id: NodeId,
  opIndex: number,
): { parentId: NodeId; index: number } {
  const parentId = draft.parents.get(id);
  if (parentId === undefined)
    throw new TransactionError(
      'The screen root cannot be moved or removed',
      opIndex,
    );
  const parent = draft.edit(parentId, opIndex);
  const index = parent.children!.indexOf(id);
  parent.children!.splice(index, 1);
  draft.invalidate();
  return { parentId, index };
}
export function attach(
  draft: Draft,
  id: NodeId,
  parentId: NodeId,
  index: number | undefined,
  opIndex: number,
) {
  const parent = draft.edit(parentId, opIndex);
  parent.children = parent.children ?? [];
  parent.children.splice(clampIndex(index, parent.children.length), 0, id);
  draft.invalidate();
}
