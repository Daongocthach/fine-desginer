/**
 * Command / transaction layer. Every edit (canvas, Layers, property panel,
 * agent) is a list of structured operations applied atomically by
 * `applyTransaction`: either the whole transaction produces a valid document
 * or nothing changes and a TransactionError is thrown.
 *
 * The function is pure. Unchanged nodes keep their object identity (copy on
 * write), so undo snapshots and memoized renderers stay cheap.
 */
import { Draft, TransactionError } from './commands-draft';
import {
  applyInsert,
  applyRemove,
  applyMove,
  applyDuplicate,
} from './commands-tree';
import { applySetLayout, applyGroup, applyUngroup } from './commands-structure';
import {
  applyUpdate,
  applyBind,
  applyUnbind,
  applySetActions,
  applySetComponent,
  applyUpdateScreen,
} from './commands-properties';
import { formatIssues, validateDocument } from './document';
import { type Rect } from './layout';
import type {
  Binding,
  ComponentRef,
  ComponentResolver,
  ContainerLayout,
  DocNode,
  Issue,
  JsonValue,
  NodeAction,
  NodeId,
  Placement,
  ScreenDocument,
  ScreenMeta,
} from './types';
export { TransactionError } from './commands-draft';

export type Operation =
  | {
      op: 'insert';
      parentId: NodeId;
      index?: number;
      rootId: NodeId;
      nodes: Record<NodeId, DocNode>;
    }
  | { op: 'remove'; nodeId: NodeId }
  | {
      op: 'update';
      nodeId: NodeId;
      set?: Record<string, JsonValue>;
      unset?: string[];
    }
  | {
      op: 'move';
      nodeId: NodeId;
      parentId: NodeId;
      index?: number;
      placement?: Placement;
      rect?: Rect;
      targetOrigin?: { x: number; y: number };
    }
  | {
      op: 'setLayout';
      nodeId: NodeId;
      layout: ContainerLayout;
      childRects?: Record<NodeId, Rect>;
      origin?: { x: number; y: number };
    }
  | { op: 'group'; nodeIds: NodeId[]; groupId: NodeId; name?: string }
  | { op: 'ungroup'; nodeId: NodeId }
  | {
      op: 'duplicate';
      nodeId: NodeId;
      idMap?: Record<NodeId, NodeId>;
      offset?: { x: number; y: number };
    }
  | { op: 'bind'; nodeId: NodeId; target: string; binding: Binding }
  | { op: 'unbind'; nodeId: NodeId; target: string }
  | { op: 'setActions'; nodeId: NodeId; actions: NodeAction[] }
  | { op: 'setComponent'; nodeId: NodeId; component: ComponentRef }
  | {
      op: 'updateScreen';
      set: Partial<Pick<ScreenMeta, 'background' | 'theme'>>;
    };

/** The operation of one kind, e.g. OperationOf<'insert'>. */
export type OperationOf<K extends Operation['op']> = Extract<
  Operation,
  { op: K }
>;

export const OPERATION_TYPES = [
  'insert',
  'remove',
  'update',
  'move',
  'setLayout',
  'group',
  'ungroup',
  'duplicate',
  'bind',
  'unbind',
  'setActions',
  'setComponent',
  'updateScreen',
] as const;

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

const baseIssueCache = new WeakMap<ScreenDocument, Set<string>>();

function issueKey(issue: Issue): string {
  return `${issue.path}|${issue.message}`;
}

function applyOne(
  draft: Draft,
  operation: Operation,
  opIndex: number,
  ctx: TransactionContext,
) {
  switch (operation.op) {
    case 'insert':
      return applyInsert(draft, operation, opIndex, ctx);
    case 'remove':
      return applyRemove(draft, operation, opIndex, ctx);
    case 'update':
      return applyUpdate(draft, operation, opIndex, ctx);
    case 'move':
      return applyMove(draft, operation, opIndex, ctx);
    case 'setLayout':
      return applySetLayout(draft, operation, opIndex, ctx);
    case 'group':
      return applyGroup(draft, operation, opIndex, ctx);
    case 'ungroup':
      return applyUngroup(draft, operation, opIndex, ctx);
    case 'duplicate':
      return applyDuplicate(draft, operation, opIndex, ctx);
    case 'bind':
      return applyBind(draft, operation, opIndex, ctx);
    case 'unbind':
      return applyUnbind(draft, operation, opIndex, ctx);
    case 'setActions':
      return applySetActions(draft, operation, opIndex, ctx);
    case 'setComponent':
      return applySetComponent(draft, operation, opIndex, ctx);
    case 'updateScreen':
      return applyUpdateScreen(draft, operation, opIndex);
    default:
      throw new TransactionError(
        `Unknown operation "${(operation as { op?: string }).op}"`,
        opIndex,
      );
  }
}

/**
 * Applies operations atomically. Throws TransactionError when an operation
 * is invalid or the resulting document has new validation errors.
 */
export function applyTransaction(
  doc: ScreenDocument,
  operations: readonly Operation[],
  ctx: TransactionContext = {},
): TransactionResult {
  if (!Array.isArray(operations))
    throw new TransactionError('Operations must be an array', null);
  const draft = new Draft(doc);
  operations.forEach((operation, index) => {
    if (!operation || typeof operation !== 'object')
      throw new TransactionError('Invalid operation', index);
    try {
      applyOne(draft, operation, index, ctx);
    } catch (error) {
      if (error instanceof TransactionError) throw error;
      throw new TransactionError(
        error instanceof Error ? error.message : 'Operation failed',
        index,
      );
    }
  });
  const next: ScreenDocument = {
    ...doc,
    screen: draft.screen,
    nodes: draft.nodes,
  };
  if (!ctx.skipValidation) {
    let before = baseIssueCache.get(doc);
    if (!before) {
      before = new Set(
        validateDocument(doc, { resolver: ctx.resolver })
          .filter((issue) => issue.severity === 'error')
          .map(issueKey),
      );
      baseIssueCache.set(doc, before);
    }
    const issues = validateDocument(next, { resolver: ctx.resolver });
    const introduced = issues.filter(
      (issue) => issue.severity === 'error' && !before!.has(issueKey(issue)),
    );
    if (introduced.length)
      throw new TransactionError(
        `Invalid result: ${formatIssues(introduced, 5)}`,
        null,
        introduced,
      );
    baseIssueCache.set(
      next,
      new Set(
        issues.filter((issue) => issue.severity === 'error').map(issueKey),
      ),
    );
  }
  return {
    doc: next,
    changed: draft.changed,
    created: draft.created,
    removed: draft.removed,
    notes: draft.notes,
  };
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
export function rebaseOperations(
  base: ScreenDocument,
  current: ScreenDocument,
  operations: readonly Operation[],
  ctx: TransactionContext = {},
): RebaseResult {
  const changedSinceBase = (id: NodeId) =>
    !sameNode(base.nodes[id], current.nodes[id]);
  let doc = current;
  const applied: Operation[] = [];
  const conflicts: RebaseConflict[] = [];
  const notes: string[] = [];
  const skippedCreated = new Set<NodeId>();
  operations.forEach((operation, index) => {
    const touched = touchedNodes(operation);
    const dependsOnSkipped = touched.find((id) => skippedCreated.has(id));
    if (dependsOnSkipped) {
      conflicts.push({
        index,
        operation,
        reason: `Depends on a skipped change (${dependsOnSkipped})`,
      });
      if (operation.op === 'insert')
        Object.keys(operation.nodes).forEach((id) => skippedCreated.add(id));
      return;
    }
    const changed = touched.find(
      (id) => base.nodes[id] !== undefined && changedSinceBase(id),
    );
    const screenChanged =
      operation.op === 'updateScreen' &&
      JSON.stringify(base.screen) !== JSON.stringify(current.screen);
    if (changed || screenChanged) {
      conflicts.push({
        index,
        operation,
        reason: screenChanged
          ? 'Screen settings changed meanwhile'
          : `"${current.nodes[changed!]?.name ?? changed}" was changed meanwhile`,
      });
      if (operation.op === 'insert')
        Object.keys(operation.nodes).forEach((id) => skippedCreated.add(id));
      if (operation.op === 'group') skippedCreated.add(operation.groupId);
      return;
    }
    try {
      const result = applyTransaction(doc, [operation], ctx);
      doc = result.doc;
      applied.push(operation);
      notes.push(...result.notes);
    } catch (error) {
      conflicts.push({
        index,
        operation,
        reason: error instanceof Error ? error.message : 'Cannot be applied',
      });
      if (operation.op === 'insert')
        Object.keys(operation.nodes).forEach((id) => skippedCreated.add(id));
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

export function assessRisk(
  before: ScreenDocument,
  after: ScreenDocument,
  operations: readonly Operation[],
): RiskSummary {
  const removedNodes = Object.keys(before.nodes).filter(
    (id) => !after.nodes[id],
  ).length;
  let writeBindings = 0;
  let writeActions = 0;
  let componentChanges = 0;
  for (const operation of operations) {
    if (operation.op === 'bind' && operation.binding?.mode !== 'read')
      writeBindings += 1;
    if (operation.op === 'setActions')
      writeActions += operation.actions.filter(
        (action) => action.type === 'writeTag',
      ).length;
    if (operation.op === 'setComponent') componentChanges += 1;
    if (operation.op === 'insert') {
      for (const node of Object.values(operation.nodes)) {
        writeBindings += Object.values(node.bindings ?? {}).filter(
          (binding) => binding.mode !== 'read',
        ).length;
        writeActions += (node.actions ?? []).filter(
          (action) => action.type === 'writeTag',
        ).length;
      }
    }
  }
  return {
    removedNodes,
    writeBindings,
    writeActions,
    componentChanges,
    risky:
      removedNodes > 5 ||
      writeBindings > 0 ||
      writeActions > 0 ||
      componentChanges > 5,
  };
}
