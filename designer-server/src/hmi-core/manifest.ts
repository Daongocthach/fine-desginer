/**
 * Component manifest and source validation, plus render checks over sample
 * and edge states (missing / stale / bad quality data, minimum size).
 */
import { parseCss, scopeClassFor, scopeCss } from './css';
import { validateNodesInto } from './document';
import {
  compileTemplate,
  instantiateTemplate,
  type CompiledTemplate,
} from './template';
import type {
  ComponentManifest,
  ComponentResolver,
  ComponentSource,
  Issue,
  JsonObject,
  JsonValue,
  PropSpec,
} from './types';

const NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,59}$/;
const EVENT_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
export const COMPONENT_KEY_RE = /^[a-z][a-z0-9-]{1,62}(\.[a-z0-9-]{1,62})?$/;
export const MAX_SOURCE_JSON_LENGTH = 256 * 1024;

function defaultMatches(spec: PropSpec, value: JsonValue | undefined): boolean {
  if (value === undefined || value === null) return true;
  switch (spec.type) {
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'string':
    case 'color':
      return typeof value === 'string';
    case 'enum':
      return typeof value === 'string' && (spec.options ?? []).includes(value);
    default:
      return true;
  }
}

export function validateManifest(
  manifest: ComponentManifest | undefined,
  path = 'manifest',
): Issue[] {
  const issues: Issue[] = [];
  const error = (where: string, message: string) =>
    issues.push({ path: where, message, severity: 'error' });
  if (!manifest || typeof manifest !== 'object')
    return [{ path, message: 'Manifest is required', severity: 'error' }];
  if (!manifest.props || typeof manifest.props !== 'object')
    error(`${path}.props`, 'props must be an object');
  const props = Object.entries(manifest.props ?? {});
  if (props.length > 80) error(`${path}.props`, 'At most 80 props');
  for (const [name, spec] of props) {
    const where = `${path}.props.${name}`;
    if (!NAME_RE.test(name)) error(where, 'Invalid prop name');
    if (
      !spec ||
      !['string', 'number', 'boolean', 'color', 'enum', 'json'].includes(
        spec.type,
      )
    ) {
      error(where, 'Invalid prop type');
      continue;
    }
    if (
      spec.type === 'enum' &&
      (!Array.isArray(spec.options) ||
        spec.options.length === 0 ||
        spec.options.some((option) => typeof option !== 'string'))
    )
      error(where, 'enum props need string options');
    if (!defaultMatches(spec, spec.default))
      error(where, 'Default value does not match the prop type');
    if (spec.translatable && spec.type !== 'string')
      error(where, 'Only string props can be translatable');
  }
  for (const [name, spec] of Object.entries(manifest.styleProps ?? {})) {
    if (!NAME_RE.test(name))
      error(`${path}.styleProps.${name}`, 'Invalid style prop name');
    if (!spec || !['color', 'length', 'number', 'string'].includes(spec.type))
      error(`${path}.styleProps.${name}`, 'Invalid style prop type');
  }
  const events = manifest.events ?? [];
  if (!Array.isArray(events) || events.length > 20)
    error(`${path}.events`, 'events must be an array (max 20)');
  const eventNames = new Set<string>();
  for (const event of Array.isArray(events) ? events : []) {
    if (!event || !EVENT_RE.test(event.name))
      error(`${path}.events`, `Invalid event name "${String(event?.name)}"`);
    else if (eventNames.has(event.name))
      error(`${path}.events`, `Duplicate event "${event.name}"`);
    else eventNames.add(event.name);
    if (event?.writesProp !== undefined && !manifest.props?.[event.writesProp])
      error(
        `${path}.events`,
        `Event "${event.name}" writes undeclared prop "${event.writesProp}"`,
      );
  }
  for (const slot of manifest.slots ?? [])
    if (!NAME_RE.test(slot))
      error(`${path}.slots`, `Invalid slot name "${slot}"`);
  const size = manifest.size;
  const inRange = (value: unknown, min = 1) =>
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= 16384;
  if (!size || !inRange(size.width) || !inRange(size.height))
    error(`${path}.size`, 'Default width/height must be 1..16384');
  for (const key of [
    'minWidth',
    'minHeight',
    'maxWidth',
    'maxHeight',
  ] as const) {
    if (size?.[key] !== undefined && !inRange(size[key]))
      error(`${path}.size.${key}`, `${key} must be 1..16384`);
  }
  if (size?.minWidth && size.width < size.minWidth)
    error(`${path}.size`, 'Default width is below minWidth');
  if (size?.minHeight && size.height < size.minHeight)
    error(`${path}.size`, 'Default height is below minHeight');
  for (const [state, values] of Object.entries(manifest.sampleStates ?? {})) {
    if (!NAME_RE.test(state))
      error(`${path}.sampleStates`, `Invalid state name "${state}"`);
    for (const name of Object.keys(values ?? {})) {
      if (!manifest.props?.[name])
        error(`${path}.sampleStates.${state}`, `Unknown prop "${name}"`);
    }
  }
  if (
    manifest.ai?.keywords &&
    (!Array.isArray(manifest.ai.keywords) || manifest.ai.keywords.length > 30)
  )
    error(`${path}.ai.keywords`, 'keywords must be an array (max 30)');
  return issues;
}

export interface CompiledComponent {
  key: string;
  source: ComponentSource;
  scopeClass: string;
  template?: CompiledTemplate;
  css?: string;
  issues: Issue[];
}

const compileCache = new Map<string, CompiledComponent>();

/** Compiles (and caches) a component version for rendering. */
export function compileComponent(
  definitionId: string,
  version: number,
  source: ComponentSource,
): CompiledComponent {
  const key = `${definitionId}@${version}`;
  const cached = compileCache.get(key);
  if (cached && cached.source === source) return cached;
  const scopeClass = scopeClassFor(definitionId, version);
  const issues: Issue[] = validateManifest(source.manifest);
  let template: CompiledTemplate | undefined;
  let css: string | undefined;
  if (source.kind === 'template') {
    template = compileTemplate(source.template, { manifest: source.manifest });
    issues.push(...template.issues);
    const parsed = parseCss(source.css ?? '');
    issues.push(...parsed.issues);
    css = scopeCss(parsed.statements, scopeClass);
  }
  const compiled: CompiledComponent = {
    key,
    source,
    scopeClass,
    template,
    css,
    issues,
  };
  if (compileCache.size > 500) compileCache.clear();
  compileCache.set(key, compiled);
  return compiled;
}

export interface SourceValidationOptions {
  resolver?: ComponentResolver;
  /** Native kinds are reserved for application-provided primitives. */
  allowNative?: boolean;
  nativeTypes?: readonly string[];
}

/** Validates a component source of any kind. */
export function validateComponentSource(
  source: ComponentSource,
  options: SourceValidationOptions = {},
): Issue[] {
  if (!source || typeof source !== 'object')
    return [
      { path: 'source', message: 'Source is required', severity: 'error' },
    ];
  if (JSON.stringify(source).length > MAX_SOURCE_JSON_LENGTH)
    return [
      {
        path: 'source',
        message: `Source exceeds ${MAX_SOURCE_JSON_LENGTH} bytes`,
        severity: 'error',
      },
    ];
  const issues = validateManifest(source.manifest);
  if (source.kind === 'template') {
    if (typeof source.template !== 'string')
      issues.push({
        path: 'template',
        message: 'template must be a string',
        severity: 'error',
      });
    else
      issues.push(
        ...compileTemplate(source.template, { manifest: source.manifest })
          .issues,
      );
    if (typeof source.css !== 'string')
      issues.push({
        path: 'css',
        message: 'css must be a string',
        severity: 'error',
      });
    else issues.push(...parseCss(source.css).issues);
  } else if (source.kind === 'composite') {
    if (!source.nodes || typeof source.nodes !== 'object')
      issues.push({
        path: 'nodes',
        message: 'nodes are required',
        severity: 'error',
      });
    else {
      validateNodesInto(source.nodes, source.rootId, issues, {
        resolver: options.resolver,
        fragment: true,
        maxNodes: 500,
      });
      for (const [name, targets] of Object.entries(source.exposes ?? {})) {
        if (!source.manifest?.props?.[name])
          issues.push({
            path: `exposes.${name}`,
            message: 'Exposed prop is not declared in the manifest',
            severity: 'error',
          });
        for (const target of Array.isArray(targets) ? targets : []) {
          if (!source.nodes[target?.node])
            issues.push({
              path: `exposes.${name}`,
              message: `Target node "${String(target?.node)}" does not exist`,
              severity: 'error',
            });
        }
      }
    }
  } else if (source.kind === 'native') {
    if (!options.allowNative)
      issues.push({
        path: 'kind',
        message: 'Native components are provided by the application only',
        severity: 'error',
      });
    else if (
      options.nativeTypes &&
      !options.nativeTypes.includes(source.nativeType)
    )
      issues.push({
        path: 'nativeType',
        message: `Unknown native type "${source.nativeType}"`,
        severity: 'error',
      });
  } else {
    issues.push({
      path: 'kind',
      message: 'kind must be template, composite or native',
      severity: 'error',
    });
  }
  return issues;
}

export function defaultProps(manifest: ComponentManifest): JsonObject {
  const props: JsonObject = {};
  for (const [name, spec] of Object.entries(manifest.props))
    if (spec.default !== undefined) props[name] = spec.default;
  return props;
}

export interface RenderCheckState {
  name: string;
  ok: boolean;
  warnings: string[];
  renderedNodes: number;
}

/**
 * Instantiates a template component in every sample state and in the edge
 * states (no data, stale, bad quality, minimum size). Expressions must not
 * fail and output must stay within limits. Used before saving AI-created
 * widgets and by the library editor.
 */
export function checkComponentRender(
  source: ComponentSource,
): RenderCheckState[] {
  if (source.kind !== 'template') return [];
  const compiled = compileTemplate(source.template, {
    manifest: source.manifest,
  });
  if (compiled.issues.some((issue) => issue.severity === 'error')) {
    return [
      {
        name: 'compile',
        ok: false,
        warnings: compiled.issues
          .filter((i) => i.severity === 'error')
          .map((i) => `${i.path}: ${i.message}`),
        renderedNodes: 0,
      },
    ];
  }
  const manifest = source.manifest;
  const defaults = defaultProps(manifest);
  const propNames = Object.keys(manifest.props);
  const qualityAll = (value: string) =>
    Object.fromEntries([
      ...propNames.map((name) => [name, value]),
      ['any', value],
    ]);
  const size = manifest.size;
  const states: Array<{
    name: string;
    props: Record<string, unknown>;
    quality: Record<string, string>;
    size: { width: number; height: number };
  }> = [
    {
      name: 'default',
      props: defaults,
      quality: qualityAll('good'),
      size: { width: size.width, height: size.height },
    },
    ...Object.entries(manifest.sampleStates ?? {}).map(([name, values]) => ({
      name,
      props: { ...defaults, ...values },
      quality: qualityAll('good'),
      size: { width: size.width, height: size.height },
    })),
    {
      name: 'missing',
      props: Object.fromEntries(
        propNames.map((name) => [
          name,
          manifest.props[name].bindable ? null : defaults[name],
        ]),
      ),
      quality: qualityAll('missing'),
      size: { width: size.width, height: size.height },
    },
    {
      name: 'stale',
      props: defaults,
      quality: qualityAll('stale'),
      size: { width: size.width, height: size.height },
    },
    {
      name: 'bad',
      props: defaults,
      quality: qualityAll('bad'),
      size: { width: size.width, height: size.height },
    },
    {
      name: 'minSize',
      props: defaults,
      quality: qualityAll('good'),
      size: { width: size.minWidth ?? 1, height: size.minHeight ?? 1 },
    },
  ];
  return states.map((state) => {
    try {
      const result = instantiateTemplate(compiled, {
        scope: { props: state.props, quality: state.quality, size: state.size },
        domScope: 'check',
      });
      return {
        name: state.name,
        ok: result.warnings.length === 0,
        warnings: result.warnings,
        renderedNodes: result.count,
      };
    } catch (cause) {
      return {
        name: state.name,
        ok: false,
        warnings: [cause instanceof Error ? cause.message : 'Render failed'],
        renderedNodes: 0,
      };
    }
  });
}
