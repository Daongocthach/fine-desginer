/** Property operations of applyTransaction: update, bindings, actions, component and screen. */
import {
  assertUnlocked,
  Draft,
  setPath,
  TransactionError,
} from './commands-draft';
import type { OperationOf, TransactionContext } from './commands';
import { ancestorsOf } from './document';
import type { Placement } from './types';

const UPDATE_PATH_RE =
  /^(name|visible|locked|overflow|slot|variant|size|placement|size\.(width|height|minWidth|maxWidth|minHeight|maxHeight)|placement\.(x|y|rotation|z|grow|alignSelf|column|row|columnSpan|rowSpan)|layout\.(gap|padding|align|justify|wrap|direction|columns|rows)|responsive\.(md|sm)|(props|style|meta)\.[a-zA-Z_][a-zA-Z0-9_]{0,59})$/;

export function applyUpdate(
  draft: Draft,
  operation: OperationOf<'update'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const current = draft.node(operation.nodeId, opIndex);
  const set = operation.set ?? {};
  const unset = operation.unset ?? [];
  const keys = [...Object.keys(set), ...unset];
  if (keys.length === 0) return;
  for (const key of keys)
    if (!UPDATE_PATH_RE.test(key))
      throw new TransactionError(`Field "${key}" cannot be updated`, opIndex);
  const onlyLockChange = keys.every((key) => key === 'locked');
  if (!onlyLockChange) assertUnlocked(draft, current.id, opIndex, ctx);
  else if (
    !ctx.ignoreLocks &&
    ancestorsOf(current.id, draft.parents).some((id) => draft.nodes[id]?.locked)
  )
    throw new TransactionError(
      `"${current.name}" is inside a locked group`,
      opIndex,
    );
  if (keys.some((key) => key === 'variant') && current.type !== 'container')
    throw new TransactionError('Only containers have a variant', opIndex);
  if (
    keys.some((key) => key.startsWith('layout.')) &&
    current.type !== 'container'
  )
    throw new TransactionError('Only containers have a layout', opIndex);
  if (Object.prototype.hasOwnProperty.call(set, 'placement')) {
    const next = set.placement as unknown as Placement;
    if (!next || next.kind !== current.placement.kind)
      throw new TransactionError(
        'Placement kind cannot change with update; use move or setLayout',
        opIndex,
      );
  }
  const node = draft.edit(current.id, opIndex) as unknown as Record<
    string,
    unknown
  >;
  for (const [key, value] of Object.entries(set))
    setPath(node, key.split('.'), structuredClone(value));
  for (const key of unset) setPath(node, key.split('.'), undefined);
  return;
}

export function applyBind(
  draft: Draft,
  operation: OperationOf<'bind'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  draft.node(operation.nodeId, opIndex);
  assertUnlocked(draft, operation.nodeId, opIndex, ctx, 'bind');
  if (
    typeof operation.target !== 'string' ||
    !/^(style\.)?[a-zA-Z_][a-zA-Z0-9_]{0,59}$/.test(operation.target)
  )
    throw new TransactionError('Invalid binding target', opIndex);
  const edited = draft.edit(operation.nodeId, opIndex);
  edited.bindings = {
    ...(edited.bindings ?? {}),
    [operation.target]: structuredClone(operation.binding),
  };
  return;
}

export function applyUnbind(
  draft: Draft,
  operation: OperationOf<'unbind'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  draft.node(operation.nodeId, opIndex);
  assertUnlocked(draft, operation.nodeId, opIndex, ctx, 'unbind');
  const edited = draft.edit(operation.nodeId, opIndex);
  if (!edited.bindings?.[operation.target]) return;
  const next = { ...edited.bindings };
  delete next[operation.target];
  edited.bindings = Object.keys(next).length ? next : undefined;
  return;
}

export function applySetActions(
  draft: Draft,
  operation: OperationOf<'setActions'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  draft.node(operation.nodeId, opIndex);
  assertUnlocked(draft, operation.nodeId, opIndex, ctx);
  const edited = draft.edit(operation.nodeId, opIndex);
  edited.actions = operation.actions.length
    ? structuredClone(operation.actions)
    : undefined;
  return;
}

export function applySetComponent(
  draft: Draft,
  operation: OperationOf<'setComponent'>,
  opIndex: number,
  ctx: TransactionContext,
) {
  const node = draft.node(operation.nodeId, opIndex);
  if (node.type !== 'component')
    throw new TransactionError(
      'Only component instances have a component reference',
      opIndex,
    );
  assertUnlocked(draft, node.id, opIndex, ctx);
  const edited = draft.edit(node.id, opIndex);
  edited.component = {
    id: operation.component.id,
    version: operation.component.version,
  };
  return;
}

export function applyUpdateScreen(
  draft: Draft,
  operation: OperationOf<'updateScreen'>,
  opIndex: number,
) {
  const allowed = ['background', 'theme'];
  for (const key of Object.keys(operation.set ?? {}))
    if (!allowed.includes(key))
      throw new TransactionError(
        `Screen field "${key}" cannot be changed here`,
        opIndex,
      );
  draft.screen = { ...draft.screen, ...structuredClone(operation.set) };
  return;
}
