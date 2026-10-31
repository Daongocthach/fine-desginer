/**
 * ScreenDocument structure helpers and validation.
 */
import { checkCssValue } from './css';
import {
  SCREEN_DOCUMENT_SCHEMA_VERSION,
  type ComponentResolver,
  type ContainerLayout,
  type DocNode,
  type Issue,
  type NodeId,
  type Placement,
  type ScreenDocument,
  type ScreenMeta,
} from './types';
import { actionTagReferences } from './script-actions';
import { textTemplateTagIds } from './text-template';
import { checkUrl } from './url-policy';
import {
  checkPlacement,
  checkSize,
  isUuid,
  manifestFor,
  validateNodeGraph,
} from './document-checks';
import {
  checkActions,
  checkBindings,
  checkComponentInstance,
  checkNodeKind,
  checkResponsive,
} from './document-node-checks';
export { UNIVERSAL_BINDING_TARGETS } from './document-node-checks';
export {
  MAX_DOCUMENT_NODES,
  MAX_DOCUMENT_DEPTH,
  MAX_CHILDREN,
  isUuid,
  checkLayout,
  validateNodeGraph,
} from './document-checks';

/** RFC 4122 v4 id from the platform CSPRNG (browser or Node 19+). */
export function newId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } })
    .crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  throw new Error('crypto.randomUUID is not available');
}

export function fixed(value: number): { mode: 'fixed'; value: number } {
  return { mode: 'fixed', value };
}

export function defaultPlacement(mode: ContainerLayout['mode']): Placement {
  if (mode === 'flex') return { kind: 'flex' };
  if (mode === 'grid')
    return { kind: 'grid', column: 1, row: 1, columnSpan: 1, rowSpan: 1 };
  return { kind: 'free', x: 0, y: 0 };
}

export function createDocument(
  screen: ScreenMeta,
  rootId: string = newId(),
): ScreenDocument {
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

export function buildParentIndex(
  nodes: Readonly<Record<NodeId, DocNode>>,
): ParentIndex {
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
export function isEffectivelyLocked(
  nodes: Readonly<Record<NodeId, DocNode>>,
  id: NodeId,
  parents: ParentIndex,
): boolean {
  if (nodes[id]?.locked) return true;
  return ancestorsOf(id, parents).some(
    (ancestor) => nodes[ancestor]?.locked === true,
  );
}

/** Ids of `id` and all its descendants, depth-first in document order. */
export function subtreeIds(
  nodes: Readonly<Record<NodeId, DocNode>>,
  id: NodeId,
): NodeId[] {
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

export function isDescendant(
  nodes: Readonly<Record<NodeId, DocNode>>,
  ancestor: NodeId,
  id: NodeId,
): boolean {
  return ancestor !== id && subtreeIds(nodes, ancestor).includes(id);
}

export function layoutModeOf(
  node: DocNode | undefined,
): ContainerLayout['mode'] {
  return node?.layout?.mode ?? 'free';
}

export interface ValidateOptions {
  resolver?: ComponentResolver;
  /** Validate a composite subtree: no tag bindings and no actions allowed. */
  fragment?: boolean;
  maxNodes?: number;
}

/** Full validation of a document. Errors make the document unsavable. */
export function validateDocument(
  doc: ScreenDocument,
  options: ValidateOptions = {},
): Issue[] {
  const issues: Issue[] = [];
  if (!doc || typeof doc !== 'object')
    return [
      { path: '', message: 'Document must be an object', severity: 'error' },
    ];
  if (doc.schemaVersion !== SCREEN_DOCUMENT_SCHEMA_VERSION)
    issues.push({
      path: 'schemaVersion',
      message: `Unsupported schema version ${String(doc.schemaVersion)}`,
      severity: 'error',
    });
  if (!Number.isInteger(doc.revision) || doc.revision < 0)
    issues.push({
      path: 'revision',
      message: 'revision must be a non-negative integer',
      severity: 'error',
    });
  const screen = doc.screen;
  if (
    !screen ||
    !Number.isInteger(screen.width) ||
    !Number.isInteger(screen.height) ||
    screen.width < 1 ||
    screen.height < 1 ||
    screen.width > 16384 ||
    screen.height > 16384
  )
    issues.push({
      path: 'screen',
      message: 'Screen width/height must be integers 1..16384',
      severity: 'error',
    });
  if (
    screen?.background !== undefined &&
    (typeof screen.background !== 'string' ||
      checkCssValue('background', screen.background))
  )
    issues.push({
      path: 'screen.background',
      message: 'Invalid background',
      severity: 'error',
    });
  if (!doc.nodes || typeof doc.nodes !== 'object')
    return [
      ...issues,
      { path: 'nodes', message: 'nodes must be an object', severity: 'error' },
    ];
  validateNodesInto(doc.nodes, doc.rootId, issues, options);
  return issues;
}

/** Node-level validation shared by documents and composite subtrees. */
export function validateNodesInto(
  nodes: Readonly<Record<NodeId, DocNode>>,
  rootId: NodeId,
  issues: Issue[],
  options: ValidateOptions = {},
) {
  validateNodeGraph(nodes, rootId, issues, options.maxNodes);
  if (
    issues.some(
      (issue) =>
        issue.severity === 'error' &&
        (issue.path === 'rootId' ||
          issue.message.includes('more than one parent')),
    )
  )
    return;
  const parents = buildParentIndex(nodes);
  const root = nodes[rootId];
  if (root && root.type !== 'container' && !options.fragment)
    issues.push({
      path: `nodes.${rootId}`,
      message: 'The root must be a container',
      severity: 'error',
    });
  const actionIds = new Set<string>();
  for (const node of Object.values(nodes)) {
    const path = `nodes.${node.id}`;
    if (typeof node.name !== 'string' || node.name.length > 200)
      issues.push({
        path: `${path}.name`,
        message: 'Name must be a string ≤ 200 chars',
        severity: 'error',
      });
    const parentId = parents.get(node.id);
    const parent = parentId ? nodes[parentId] : undefined;
    const parentMode = parent ? layoutModeOf(parent) : 'free';
    if (node.id !== rootId)
      checkPlacement(
        node.placement,
        parent?.type === 'component' ? 'free' : parentMode,
        `${path}.placement`,
        issues,
      );
    checkSize(node.size, `${path}.size`, issues);
    checkNodeKind(node, path, parentId, rootId, issues);
    if (
      node.overflow !== undefined &&
      !['visible', 'hidden', 'auto'].includes(node.overflow)
    )
      issues.push({
        path: `${path}.overflow`,
        message: 'Invalid overflow',
        severity: 'error',
      });
    if (
      node.props !== undefined &&
      (typeof node.props !== 'object' ||
        Array.isArray(node.props) ||
        node.props === null)
    )
      issues.push({
        path: `${path}.props`,
        message: 'props must be an object',
        severity: 'error',
      });
    checkResponsive(node, path, parentMode, issues);

    const manifest =
      node.type === 'component'
        ? manifestFor(node, options.resolver)
        : undefined;
    if (
      node.type === 'component' &&
      options.resolver &&
      node.component &&
      !manifest
    )
      issues.push({
        path: `${path}.component`,
        message: `Component ${node.component.id}@${node.component.version} is not available`,
        severity: 'error',
      });
    if (manifest) checkComponentInstance(node, path, nodes, manifest, issues);

    checkBindings(node, path, manifest, options.fragment, issues);

    checkActions(node, path, manifest, options.fragment, actionIds, issues);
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

const ASSET_IN_TEXT_RE =
  /asset:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/gi;

function collectAssets(value: unknown, into: Set<string>, depth = 0) {
  if (depth > 20) return;
  if (typeof value === 'string') {
    for (const match of value.matchAll(ASSET_IN_TEXT_RE))
      into.add(match[1].toLowerCase());
  } else if (Array.isArray(value))
    value.forEach((item) => collectAssets(item, into, depth + 1));
  else if (value && typeof value === 'object')
    Object.values(value).forEach((item) =>
      collectAssets(item, into, depth + 1),
    );
}

/**
 * Tags an HTML widget's code names (`config.htmlTagRefs`, resolved by the
 * designer when the HTML is saved): all read, those with `write` written too.
 */
export function htmlTagReferences(props: unknown): {
  tagIds: string[];
  writableTagIds: string[];
} {
  const refs =
    props && typeof props === 'object'
      ? (props as Record<string, unknown>).htmlTagRefs
      : undefined;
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

export function collectReferences(
  nodes: Readonly<Record<NodeId, DocNode>>,
): DocumentReferences {
  const components = new Map<string, { id: string; version: number }>();
  const tagIds = new Set<string>();
  const writable = new Set<string>();
  const assets = new Set<string>();
  const screens = new Set<string>();
  for (const node of Object.values(nodes)) {
    if (node.component)
      components.set(`${node.component.id}@${node.component.version}`, {
        id: node.component.id,
        version: node.component.version,
      });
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
      if (action.type === 'navigate' && action.target)
        screens.add(action.target);
      if (
        action.type === 'openPopup' &&
        isUuid(action.target) &&
        !nodes[action.target]
      )
        screens.add(action.target);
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
export function collectReadTagIds(
  nodes: Readonly<Record<NodeId, DocNode>>,
): string[] {
  const ids = new Set<string>();
  for (const node of Object.values(nodes)) {
    for (const binding of Object.values(node.bindings ?? {}))
      if (binding?.tagId && binding.mode !== 'write') ids.add(binding.tagId);
    for (const tagId of textTemplateTagIds(node.props)) ids.add(tagId);
    for (const tagId of htmlTagReferences(node.props).tagIds) ids.add(tagId);
    for (const tagId of formulaTagIdsOfMeta(node.meta)) ids.add(tagId);
    for (const action of node.actions ?? []) {
      const mode = action.config?.mode;
      if (
        action.type === 'writeTag' &&
        action.target &&
        (mode === 'toggle' || mode === 'increment')
      )
        ids.add(action.target);
    }
  }
  return [...ids].sort();
}

export function hasErrors(issues: readonly Issue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}

export function formatIssues(issues: readonly Issue[], limit = 10): string {
  const errors = issues.filter((issue) => issue.severity === 'error');
  const shown = errors
    .slice(0, limit)
    .map((issue) => `${issue.path}: ${issue.message}`);
  return errors.length > limit
    ? `${shown.join('; ')}; … ${errors.length - limit} more`
    : shown.join('; ');
}

/** Image props: validates URL props (`src`, `image`, …) against the asset policy. */
export function checkImageUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return 'must be a URL string';
  const check = checkUrl(value, ['asset', 'upload', 'data-image']);
  return check.ok ? null : (check.reason ?? 'URL not allowed');
}
