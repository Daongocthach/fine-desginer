/**
 * ScreenDocument structure helpers and validation.
 */
import { checkContainerStyle, checkCssValue, CONTAINER_STYLE_KEYS } from './css';
import { checkExpression } from './expr';
import {
  SCREEN_DOCUMENT_SCHEMA_VERSION,
  type ComponentManifest,
  type ComponentResolver,
  type ContainerLayout,
  type DocNode,
  type Issue,
  type NodeId,
  type NodeSize,
  type Placement,
  type ScreenDocument,
  type ScreenMeta,
} from './types';
import { actionTagReferences } from './script-actions';
import { textTemplateTagIds } from './text-template';
import { checkUrl } from './url-policy';

export const MAX_DOCUMENT_NODES = 5000;
export const MAX_DOCUMENT_DEPTH = 64;
export const MAX_CHILDREN = 2000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NODE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_:.-]{0,99}$/;
const PROP_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,59}$/;
export const UNIVERSAL_BINDING_TARGETS = ['visible', 'disabled'] as const;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** RFC 4122 v4 id from the platform CSPRNG (browser or Node 19+). */
export function newId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  throw new Error('crypto.randomUUID is not available');
}

export function fixed(value: number): { mode: 'fixed'; value: number } {
  return { mode: 'fixed', value };
}

export function defaultPlacement(mode: ContainerLayout['mode']): Placement {
  if (mode === 'flex') return { kind: 'flex' };
  if (mode === 'grid') return { kind: 'grid', column: 1, row: 1, columnSpan: 1, rowSpan: 1 };
  return { kind: 'free', x: 0, y: 0 };
}

export function createDocument(screen: ScreenMeta, rootId: string = newId()): ScreenDocument {
  return {
    schemaVersion: SCREEN_DOCUMENT_SCHEMA_VERSION,
    revision: 0,
    screen,
    rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        name: 'Screen',
        type: 'container',
        layout: { mode: 'free' },
        children: [],
        placement: { kind: 'free', x: 0, y: 0 },
        size: { width: { mode: 'fill' }, height: { mode: 'fill' } },
      },
    },
  };
}

export type ParentIndex = Map<NodeId, NodeId>;

export function buildParentIndex(nodes: Readonly<Record<NodeId, DocNode>>): ParentIndex {
  const parents: ParentIndex = new Map();
  for (const node of Object.values(nodes)) {
    for (const child of node.children ?? []) parents.set(child, node.id);
  }
  return parents;
}

export function ancestorsOf(id: NodeId, parents: ParentIndex): NodeId[] {
  const result: NodeId[] = [];
  const seen = new Set<NodeId>([id]);
  let current = parents.get(id);
  while (current !== undefined && !seen.has(current)) {
    result.push(current);
    seen.add(current);
    current = parents.get(current);
  }
  return result;
}

/** A node is locked when it or one of its ancestors is locked. */
export function isEffectivelyLocked(nodes: Readonly<Record<NodeId, DocNode>>, id: NodeId, parents: ParentIndex): boolean {
  if (nodes[id]?.locked) return true;
  return ancestorsOf(id, parents).some((ancestor) => nodes[ancestor]?.locked === true);
}

/** Ids of `id` and all its descendants, depth-first in document order. */
export function subtreeIds(nodes: Readonly<Record<NodeId, DocNode>>, id: NodeId): NodeId[] {
  const result: NodeId[] = [];
  const stack = [id];
  const seen = new Set<NodeId>();
  while (stack.length) {
    const current = stack.pop()!;
    if (seen.has(current) || !nodes[current]) continue;
    seen.add(current);
    result.push(current);
    const children = nodes[current].children ?? [];
    for (let i = children.length - 1; i >= 0; i -= 1) stack.push(children[i]);
  }
  return result;
}

export function isDescendant(nodes: Readonly<Record<NodeId, DocNode>>, ancestor: NodeId, id: NodeId): boolean {
  return ancestor !== id && subtreeIds(nodes, ancestor).includes(id);
}

export function layoutModeOf(node: DocNode | undefined): ContainerLayout['mode'] {
  return node?.layout?.mode ?? 'free';
}

function isFiniteNumber(value: unknown, min = -1e6, max = 1e6): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function checkSize(size: NodeSize | undefined, path: string, issues: Issue[]) {
  if (!size || typeof size !== 'object') {
    issues.push({ path, message: 'Size is required', severity: 'error' });
    return;
  }
  for (const axis of ['width', 'height'] as const) {
    const spec = size[axis];
    if (!spec || typeof spec !== 'object') issues.push({ path: `${path}.${axis}`, message: 'Size axis is required', severity: 'error' });
    else if (spec.mode === 'fixed') {
      if (!isFiniteNumber(spec.value, 0, 100000)) issues.push({ path: `${path}.${axis}`, message: 'Fixed size must be 0..100000', severity: 'error' });
    } else if (spec.mode !== 'fill' && spec.mode !== 'hug') {
      issues.push({ path: `${path}.${axis}`, message: 'Size mode must be fixed, fill or hug', severity: 'error' });
    }
  }
  for (const key of ['minWidth', 'maxWidth', 'minHeight', 'maxHeight'] as const) {
    if (size[key] !== undefined && !isFiniteNumber(size[key], 0, 100000))
      issues.push({ path: `${path}.${key}`, message: `${key} must be 0..100000`, severity: 'error' });
  }
}

export function checkLayout(layout: ContainerLayout | undefined, path: string, issues: Issue[]) {
  if (!layout || typeof layout !== 'object') {
    issues.push({ path, message: 'Containers need a layout', severity: 'error' });
    return;
  }
  const numberField = (value: unknown, name: string) => {
    if (value !== undefined && !isFiniteNumber(value, 0, 10000)) issues.push({ path: `${path}.${name}`, message: `${name} must be 0..10000`, severity: 'error' });
  };
  numberField(layout.padding, 'padding');
  if (layout.mode === 'free') return;
  numberField(layout.gap, 'gap');
  if (layout.mode === 'flex') {
    if (layout.direction !== 'row' && layout.direction !== 'column')
      issues.push({ path: `${path}.direction`, message: 'direction must be row or column', severity: 'error' });
    if (layout.align !== undefined && !['start', 'center', 'end', 'stretch'].includes(layout.align))
      issues.push({ path: `${path}.align`, message: 'Invalid align', severity: 'error' });
    if (layout.justify !== undefined && !['start', 'center', 'end', 'between', 'around', 'evenly'].includes(layout.justify))
      issues.push({ path: `${path}.justify`, message: 'Invalid justify', severity: 'error' });
    return;
  }
  if (layout.mode === 'grid') {
    for (const key of ['columns', 'rows'] as const) {
      const tracks = layout[key];
      if (!Array.isArray(tracks) || tracks.length < 1 || tracks.length > 48) {
        issues.push({ path: `${path}.${key}`, message: `${key} must list 1..48 tracks`, severity: 'error' });
        continue;
      }
      for (const track of tracks) {
        if (typeof track !== 'string' || !/^(auto|min-content|max-content|\d{1,5}(\.\d+)?(px|fr|%)|minmax\(\d{1,5}px, ?\d{1,3}(\.\d+)?fr\))$/.test(track))
          issues.push({ path: `${path}.${key}`, message: `Invalid track "${String(track)}"`, severity: 'error' });
      }
    }
    return;
  }
  issues.push({ path: `${path}.mode`, message: 'Layout mode must be free, flex or grid', severity: 'error' });
}

function checkPlacement(placement: Placement | undefined, parentMode: ContainerLayout['mode'], path: string, issues: Issue[]) {
  if (!placement || typeof placement !== 'object') {
    issues.push({ path, message: 'Placement is required', severity: 'error' });
    return;
  }
  if (placement.kind !== parentMode) {
    issues.push({ path, message: `Placement "${placement.kind}" does not match the parent layout "${parentMode}"`, severity: 'error' });
    return;
  }
  if (placement.z !== undefined && !(Number.isInteger(placement.z) && Math.abs(placement.z) <= 10000))
    issues.push({ path: `${path}.z`, message: 'z must be an integer within ±10000', severity: 'error' });
  if (placement.kind === 'free') {
    if (!isFiniteNumber(placement.x) || !isFiniteNumber(placement.y)) issues.push({ path, message: 'x and y must be finite numbers within ±1e6', severity: 'error' });
    if (placement.rotation !== undefined && !isFiniteNumber(placement.rotation, -360, 360))
      issues.push({ path: `${path}.rotation`, message: 'rotation must be within ±360', severity: 'error' });
  } else if (placement.kind === 'grid') {
    for (const key of ['column', 'row', 'columnSpan', 'rowSpan'] as const) {
      if (!Number.isInteger(placement[key]) || placement[key] < 1 || placement[key] > 48)
        issues.push({ path: `${path}.${key}`, message: `${key} must be 1..48`, severity: 'error' });
    }
  } else if (placement.grow !== undefined && !isFiniteNumber(placement.grow, 0, 100)) {
    issues.push({ path: `${path}.grow`, message: 'grow must be 0..100', severity: 'error' });
  }
}

export interface ValidateOptions {
  resolver?: ComponentResolver;
  /** Validate a composite subtree: no tag bindings and no actions allowed. */
  fragment?: boolean;
  maxNodes?: number;
}

/** Checks the node graph: ids, single parent, reachability, no cycles, depth. */
export function validateNodeGraph(nodes: Readonly<Record<NodeId, DocNode>>, rootId: NodeId, issues: Issue[], maxNodes = MAX_DOCUMENT_NODES) {
  const ids = Object.keys(nodes);
  if (ids.length > maxNodes) issues.push({ path: 'nodes', message: `Too many nodes (max ${maxNodes})`, severity: 'error' });
  if (!nodes[rootId]) {
    issues.push({ path: 'rootId', message: 'Root node does not exist', severity: 'error' });
    return;
  }
  const parentOf = new Map<NodeId, NodeId>();
  for (const id of ids) {
    const node = nodes[id];
    if (!node || typeof node !== 'object' || node.id !== id) {
      issues.push({ path: `nodes.${id}`, message: 'Node key and id differ', severity: 'error' });
      continue;
    }
    if (!NODE_ID_RE.test(id)) issues.push({ path: `nodes.${id}`, message: 'Invalid node id', severity: 'error' });
    const children = node.children ?? [];
    if (!Array.isArray(children)) {
      issues.push({ path: `nodes.${id}.children`, message: 'children must be an array', severity: 'error' });
      continue;
    }
    if (children.length > MAX_CHILDREN) issues.push({ path: `nodes.${id}.children`, message: `Too many children (max ${MAX_CHILDREN})`, severity: 'error' });
    for (const child of children) {
      if (!nodes[child]) issues.push({ path: `nodes.${id}.children`, message: `Child "${child}" does not exist`, severity: 'error' });
      else if (parentOf.has(child)) issues.push({ path: `nodes.${child}`, message: 'Node has more than one parent', severity: 'error' });
      else if (child === rootId) issues.push({ path: `nodes.${id}.children`, message: 'The root cannot be a child', severity: 'error' });
      else parentOf.set(child, id);
    }
  }
  // Reachability from the root also rules out cycles (a cycle is unreachable).
  const reached = new Set<NodeId>();
  const stack: Array<[NodeId, number]> = [[rootId, 1]];
  while (stack.length) {
    const [id, depth] = stack.pop()!;
    if (reached.has(id)) continue;
    reached.add(id);
    if (depth > MAX_DOCUMENT_DEPTH) {
      issues.push({ path: `nodes.${id}`, message: `Tree is deeper than ${MAX_DOCUMENT_DEPTH}`, severity: 'error' });
      continue;
    }
    for (const child of nodes[id]?.children ?? []) if (nodes[child]) stack.push([child, depth + 1]);
  }
  for (const id of ids) {
    if (!reached.has(id)) issues.push({ path: `nodes.${id}`, message: 'Node is not reachable from the root (orphan or cycle)', severity: 'error' });
  }
}

function manifestFor(node: DocNode, resolver: ComponentResolver | undefined): ComponentManifest | undefined {
  if (!resolver || !node.component) return undefined;
  return resolver(node.component)?.source.manifest;
}

function checkPropValue(spec: ComponentManifest['props'][string], value: unknown): string | null {
  if (value === null) return null;
  switch (spec.type) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return 'must be a number';
      if (spec.min !== undefined && value < spec.min) return `must be ≥ ${spec.min}`;
      if (spec.max !== undefined && value > spec.max) return `must be ≤ ${spec.max}`;
      return null;
    case 'boolean':
      return typeof value === 'boolean' ? null : 'must be a boolean';
    case 'string':
      return typeof value === 'string' && value.length <= 10000 ? null : 'must be a string (≤ 10000 chars)';
    case 'color':
      return typeof value === 'string' && checkCssValue('color', value) === null && value.length <= 100 ? null : 'must be a CSS color';
    case 'enum':
      return typeof value === 'string' && (spec.options ?? []).includes(value) ? null : `must be one of ${(spec.options ?? []).join(', ')}`;
    case 'json':
      return null;
    default:
      return 'has an unknown type';
  }
}

/** Full validation of a document. Errors make the document unsavable. */
export function validateDocument(doc: ScreenDocument, options: ValidateOptions = {}): Issue[] {
  const issues: Issue[] = [];
  if (!doc || typeof doc !== 'object') return [{ path: '', message: 'Document must be an object', severity: 'error' }];
  if (doc.schemaVersion !== SCREEN_DOCUMENT_SCHEMA_VERSION)
    issues.push({ path: 'schemaVersion', message: `Unsupported schema version ${String(doc.schemaVersion)}`, severity: 'error' });
  if (!Number.isInteger(doc.revision) || doc.revision < 0) issues.push({ path: 'revision', message: 'revision must be a non-negative integer', severity: 'error' });
  const screen = doc.screen;
  if (!screen || !Number.isInteger(screen.width) || !Number.isInteger(screen.height) || screen.width < 1 || screen.height < 1 || screen.width > 16384 || screen.height > 16384)
    issues.push({ path: 'screen', message: 'Screen width/height must be integers 1..16384', severity: 'error' });
  if (screen?.background !== undefined && (typeof screen.background !== 'string' || checkCssValue('background', screen.background)))
    issues.push({ path: 'screen.background', message: 'Invalid background', severity: 'error' });
  if (!doc.nodes || typeof doc.nodes !== 'object') return [...issues, { path: 'nodes', message: 'nodes must be an object', severity: 'error' }];
  validateNodesInto(doc.nodes, doc.rootId, issues, options);
  return issues;
}

/** Node-level validation shared by documents and composite subtrees. */
export function validateNodesInto(nodes: Readonly<Record<NodeId, DocNode>>, rootId: NodeId, issues: Issue[], options: ValidateOptions = {}) {
  validateNodeGraph(nodes, rootId, issues, options.maxNodes);
  if (issues.some((issue) => issue.severity === 'error' && (issue.path === 'rootId' || issue.message.includes('more than one parent')))) return;
  const parents = buildParentIndex(nodes);
  const root = nodes[rootId];
  if (root && root.type !== 'container' && !options.fragment) issues.push({ path: `nodes.${rootId}`, message: 'The root must be a container', severity: 'error' });
  const actionIds = new Set<string>();
  for (const node of Object.values(nodes)) {
    const path = `nodes.${node.id}`;
    if (typeof node.name !== 'string' || node.name.length > 200) issues.push({ path: `${path}.name`, message: 'Name must be a string ≤ 200 chars', severity: 'error' });
    const parentId = parents.get(node.id);
    const parent = parentId ? nodes[parentId] : undefined;
    const parentMode = parent ? layoutModeOf(parent) : 'free';
    if (node.id !== rootId) checkPlacement(node.placement, parent?.type === 'component' ? 'free' : parentMode, `${path}.placement`, issues);
    checkSize(node.size, `${path}.size`, issues);
    if (node.type === 'container') {
      checkLayout(node.layout, `${path}.layout`, issues);
      if (node.component) issues.push({ path, message: 'Containers cannot reference a component', severity: 'error' });
      if (node.variant !== undefined && node.variant !== 'frame' && node.variant !== 'popup')
        issues.push({ path: `${path}.variant`, message: 'variant must be frame or popup', severity: 'error' });
      if (node.variant === 'popup' && parentId !== rootId) issues.push({ path, message: 'Popups must be direct children of the screen', severity: 'error' });
      for (const [key, value] of Object.entries(node.style ?? {})) {
        const problem = checkContainerStyle(key, value);
        if (problem) issues.push({ path: `${path}.style.${key}`, message: problem, severity: 'error' });
      }
    } else if (node.type === 'component') {
      if (!node.component || typeof node.component.id !== 'string' || !Number.isInteger(node.component.version) || node.component.version < 1)
        issues.push({ path: `${path}.component`, message: 'Component reference {id, version} is required', severity: 'error' });
      if (node.layout) issues.push({ path: `${path}.layout`, message: 'Only containers have a layout', severity: 'error' });
    } else {
      issues.push({ path: `${path}.type`, message: 'type must be container or component', severity: 'error' });
    }
    if (node.overflow !== undefined && !['visible', 'hidden', 'auto'].includes(node.overflow))
      issues.push({ path: `${path}.overflow`, message: 'Invalid overflow', severity: 'error' });
    if (node.props !== undefined && (typeof node.props !== 'object' || Array.isArray(node.props) || node.props === null))
      issues.push({ path: `${path}.props`, message: 'props must be an object', severity: 'error' });
    if (node.responsive) {
      for (const [breakpoint, override] of Object.entries(node.responsive)) {
        if (breakpoint !== 'md' && breakpoint !== 'sm') issues.push({ path: `${path}.responsive`, message: `Unknown breakpoint ${breakpoint}`, severity: 'error' });
        if (override?.layout) checkLayout(override.layout, `${path}.responsive.${breakpoint}.layout`, issues);
        if (override?.placement) checkPlacement(override.placement, parentMode, `${path}.responsive.${breakpoint}.placement`, issues);
      }
    }

    const manifest = node.type === 'component' ? manifestFor(node, options.resolver) : undefined;
    if (node.type === 'component' && options.resolver && node.component && !manifest)
      issues.push({ path: `${path}.component`, message: `Component ${node.component.id}@${node.component.version} is not available`, severity: 'error' });
    if (manifest) {
      for (const [name, value] of Object.entries(node.props ?? {})) {
        const spec = manifest.props[name];
        if (!spec) {
          if (!manifest.additionalProps) issues.push({ path: `${path}.props.${name}`, message: `Prop "${name}" is not declared by the component`, severity: 'warning' });
          continue;
        }
        const problem = checkPropValue(spec, value);
        if (problem) issues.push({ path: `${path}.props.${name}`, message: `${name} ${problem}`, severity: 'error' });
      }
      for (const [name, value] of Object.entries(node.style ?? {})) {
        const spec = manifest.styleProps?.[name];
        if (!spec) issues.push({ path: `${path}.style.${name}`, message: `Style "${name}" is not declared by the component`, severity: 'error' });
        else if (typeof value !== 'string' && typeof value !== 'number') issues.push({ path: `${path}.style.${name}`, message: 'Invalid style value', severity: 'error' });
        else if (checkCssValue('color', String(value))) issues.push({ path: `${path}.style.${name}`, message: 'Invalid style value', severity: 'error' });
      }
      const slots = new Set(manifest.slots ?? []);
      for (const child of node.children ?? []) {
        const slot = nodes[child]?.slot ?? 'default';
        if (!slots.has(slot)) issues.push({ path: `nodes.${child}.slot`, message: `Component has no slot "${slot}"`, severity: 'error' });
      }
    }

    const bindings = node.bindings ?? {};
    if (typeof bindings !== 'object' || Array.isArray(bindings)) issues.push({ path: `${path}.bindings`, message: 'bindings must be an object', severity: 'error' });
    else {
      if (options.fragment && Object.keys(bindings).length)
        issues.push({ path: `${path}.bindings`, message: 'Composite components cannot bind tags directly; expose a prop instead', severity: 'error' });
      for (const [target, binding] of Object.entries(bindings)) {
        const bpath = `${path}.bindings.${target}`;
        if (!binding || typeof binding !== 'object') {
          issues.push({ path: bpath, message: 'Invalid binding', severity: 'error' });
          continue;
        }
        if (!isUuid(binding.tagId)) issues.push({ path: bpath, message: 'tagId must be a UUID', severity: 'error' });
        if (!['read', 'write', 'readwrite'].includes(binding.mode)) issues.push({ path: bpath, message: 'mode must be read, write or readwrite', severity: 'error' });
        if (binding.expression !== undefined) {
          const problem = typeof binding.expression === 'string' ? checkExpression(binding.expression, ['value', 'quality', 'props']) : 'expression must be a string';
          if (problem) issues.push({ path: `${bpath}.expression`, message: problem, severity: 'error' });
        }
        const universal = (UNIVERSAL_BINDING_TARGETS as readonly string[]).includes(target);
        if (target.startsWith('style.')) {
          const key = target.slice(6);
          if (node.type === 'container' ? !Object.prototype.hasOwnProperty.call(CONTAINER_STYLE_KEYS, key) : manifest && !manifest.styleProps?.[key])
            issues.push({ path: bpath, message: `Style "${key}" cannot be bound`, severity: 'error' });
        } else if (!universal) {
          if (node.type === 'container') issues.push({ path: bpath, message: `Containers can bind only visible, disabled and style.*, not "${target}"`, severity: 'error' });
          else if (!PROP_NAME_RE.test(target)) issues.push({ path: bpath, message: 'Invalid binding target', severity: 'error' });
          else if (manifest) {
            const spec = manifest.props[target];
            if (!spec && !manifest.additionalProps) issues.push({ path: bpath, message: `Prop "${target}" is not declared by the component`, severity: 'error' });
            else if (spec && spec.bindable === false) issues.push({ path: bpath, message: `Prop "${target}" is not bindable`, severity: 'error' });
          }
        }
      }
    }

    const actions = node.actions ?? [];
    if (!Array.isArray(actions)) issues.push({ path: `${path}.actions`, message: 'actions must be an array', severity: 'error' });
    else {
      if (options.fragment && actions.length) issues.push({ path: `${path}.actions`, message: 'Composite components cannot define actions; instances do', severity: 'error' });
      if (actions.length > 20) issues.push({ path: `${path}.actions`, message: 'At most 20 actions per node', severity: 'error' });
      const events = node.type === 'container' ? ['click'] : manifest ? (manifest.events ?? []).map((event) => event.name) : undefined;
      for (const [index, action] of actions.entries()) {
        const apath = `${path}.actions[${index}]`;
        if (!action || typeof action !== 'object' || typeof action.id !== 'string' || !action.id) {
          issues.push({ path: apath, message: 'Action needs an id', severity: 'error' });
          continue;
        }
        if (actionIds.has(action.id)) issues.push({ path: apath, message: 'Duplicate action id', severity: 'error' });
        actionIds.add(action.id);
        if (typeof action.event !== 'string' || (events && !events.includes(action.event)))
          issues.push({ path: apath, message: `Event "${String(action.event)}" is not supported by this node`, severity: 'error' });
        if (!['navigate', 'openPopup', 'closePopup', 'writeTag'].includes(action.type))
          issues.push({ path: apath, message: `Unknown action type "${String(action.type)}"`, severity: 'error' });
        if ((action.type === 'navigate' || action.type === 'writeTag') && !isUuid(action.target))
          issues.push({ path: apath, message: `${action.type} needs a target id`, severity: 'error' });
        if (action.type === 'openPopup' && (typeof action.target !== 'string' || !action.target))
          issues.push({ path: apath, message: 'openPopup needs a target', severity: 'error' });
        if (action.type === 'writeTag') {
          const mode = action.config?.mode ?? 'set';
          if (!['set', 'toggle', 'increment'].includes(mode)) issues.push({ path: apath, message: 'Invalid write mode', severity: 'error' });
          if (mode === 'set' && (action.config?.value === undefined || action.config.value === null))
            issues.push({ path: apath, message: 'Write "set" needs a value', severity: 'error' });
        }
      }
    }
  }
}

export interface DocumentReferences {
  components: Array<{ id: string; version: number }>;
  tagIds: string[];
  /** Tags written by actions or write bindings. */
  writableTagIds: string[];
  assetIds: string[];
  screenIds: string[];
}

const ASSET_IN_TEXT_RE = /asset:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/gi;

function collectAssets(value: unknown, into: Set<string>, depth = 0) {
  if (depth > 20) return;
  if (typeof value === 'string') {
    for (const match of value.matchAll(ASSET_IN_TEXT_RE)) into.add(match[1].toLowerCase());
  } else if (Array.isArray(value)) value.forEach((item) => collectAssets(item, into, depth + 1));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => collectAssets(item, into, depth + 1));
}

/**
 * Tags an HTML widget's code names (`config.htmlTagRefs`, resolved by the
 * designer when the HTML is saved): all read, those with `write` written too.
 */
export function htmlTagReferences(props: unknown): { tagIds: string[]; writableTagIds: string[] } {
  const refs = props && typeof props === 'object' ? (props as Record<string, unknown>).htmlTagRefs : undefined;
  const tagIds = new Set<string>();
  const writable = new Set<string>();
  if (Array.isArray(refs)) {
    for (const ref of refs.slice(0, 200)) {
      if (!ref || typeof ref !== 'object') continue;
      const { tagId, write } = ref as Record<string, unknown>;
      if (!isUuid(tagId)) continue;
      tagIds.add(tagId);
      if (write === true) writable.add(tagId);
    }
  }
  return { tagIds: [...tagIds], writableTagIds: [...writable] };
}

export function collectReferences(nodes: Readonly<Record<NodeId, DocNode>>): DocumentReferences {
  const components = new Map<string, { id: string; version: number }>();
  const tagIds = new Set<string>();
  const writable = new Set<string>();
  const assets = new Set<string>();
  const screens = new Set<string>();
  for (const node of Object.values(nodes)) {
    if (node.component) components.set(`${node.component.id}@${node.component.version}`, { id: node.component.id, version: node.component.version });
    for (const binding of Object.values(node.bindings ?? {})) {
      if (!binding?.tagId) continue;
      tagIds.add(binding.tagId);
      if (binding.mode !== 'read') writable.add(binding.tagId);
    }
    // Text templates only read their tags.
    for (const tagId of textTemplateTagIds(node.props)) tagIds.add(tagId);
    // HTML widgets read and write the tags their code names.
    const html = htmlTagReferences(node.props);
    html.tagIds.forEach((id) => tagIds.add(id));
    html.writableTagIds.forEach((id) => writable.add(id));
    // Binding formulas read their extra tags too.
    for (const tagId of formulaTagIdsOfMeta(node.meta)) tagIds.add(tagId);
    for (const action of node.actions ?? []) {
      if (action.type === 'writeTag' && action.target) {
        tagIds.add(action.target);
        writable.add(action.target);
      }
      if (action.type === 'navigate' && action.target) screens.add(action.target);
      if (action.type === 'openPopup' && isUuid(action.target) && !nodes[action.target]) screens.add(action.target);
    }
    // Actions the document model does not represent (non-click events,
    // RUN_SCRIPT) still read and write tags at runtime.
    const legacyActions = node.meta?.legacyActions;
    if (Array.isArray(legacyActions)) {
      const references = actionTagReferences(legacyActions);
      references.tagIds.forEach((id) => tagIds.add(id));
      references.writableTagIds.forEach((id) => writable.add(id));
    }
    collectAssets(node.props, assets);
    collectAssets(node.style, assets);
  }
  return {
    components: [...components.values()],
    tagIds: [...tagIds],
    writableTagIds: [...writable],
    assetIds: [...assets],
    screenIds: [...screens],
  };
}

/** Extra tags of binding formulas, kept by the legacy converter in `meta.formulaTagIds`. */
export function formulaTagIdsOfMeta(meta: unknown): string[] {
  if (!meta || typeof meta !== 'object') return [];
  const ids = (meta as { formulaTagIds?: unknown }).formulaTagIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => isUuid(id)) : [];
}

/** Tags a renderer must subscribe to: read bindings, text templates and relative write targets. */
export function collectReadTagIds(nodes: Readonly<Record<NodeId, DocNode>>): string[] {
  const ids = new Set<string>();
  for (const node of Object.values(nodes)) {
    for (const binding of Object.values(node.bindings ?? {})) if (binding?.tagId && binding.mode !== 'write') ids.add(binding.tagId);
    for (const tagId of textTemplateTagIds(node.props)) ids.add(tagId);
    for (const tagId of htmlTagReferences(node.props).tagIds) ids.add(tagId);
    for (const tagId of formulaTagIdsOfMeta(node.meta)) ids.add(tagId);
    for (const action of node.actions ?? []) {
      const mode = action.config?.mode;
      if (action.type === 'writeTag' && action.target && (mode === 'toggle' || mode === 'increment')) ids.add(action.target);
    }
  }
  return [...ids].sort();
}

export function hasErrors(issues: readonly Issue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}

export function formatIssues(issues: readonly Issue[], limit = 10): string {
  const errors = issues.filter((issue) => issue.severity === 'error');
  const shown = errors.slice(0, limit).map((issue) => `${issue.path}: ${issue.message}`);
  return errors.length > limit ? `${shown.join('; ')}; … ${errors.length - limit} more` : shown.join('; ');
}

/** Image props: validates URL props (`src`, `image`, …) against the asset policy. */
export function checkImageUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return 'must be a URL string';
  const check = checkUrl(value, ['asset', 'upload', 'data-image']);
  return check.ok ? null : (check.reason ?? 'URL not allowed');
}
