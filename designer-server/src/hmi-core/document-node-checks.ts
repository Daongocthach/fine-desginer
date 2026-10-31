/**
 * Per-node checks of validateNodesInto (document.ts): node kind, responsive
 * overrides, component instance props/styles/slots, bindings and actions.
 */
import {
  checkContainerStyle,
  checkCssValue,
  CONTAINER_STYLE_KEYS,
} from './css';
import {
  checkLayout,
  checkPlacement,
  checkPropValue,
  isUuid,
} from './document-checks';
import { checkExpression } from './expr';
import type {
  ComponentManifest,
  ContainerLayout,
  DocNode,
  Issue,
  NodeId,
} from './types';

const PROP_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,59}$/;
export const UNIVERSAL_BINDING_TARGETS = ['visible', 'disabled'] as const;

/** Container or component specifics; any other type is an error. */
export function checkNodeKind(
  node: DocNode,
  path: string,
  parentId: NodeId | undefined,
  rootId: NodeId,
  issues: Issue[],
) {
  if (node.type === 'container') {
    checkLayout(node.layout, `${path}.layout`, issues);
    if (node.component)
      issues.push({
        path,
        message: 'Containers cannot reference a component',
        severity: 'error',
      });
    if (
      node.variant !== undefined &&
      node.variant !== 'frame' &&
      node.variant !== 'popup'
    )
      issues.push({
        path: `${path}.variant`,
        message: 'variant must be frame or popup',
        severity: 'error',
      });
    if (node.variant === 'popup' && parentId !== rootId)
      issues.push({
        path,
        message: 'Popups must be direct children of the screen',
        severity: 'error',
      });
    for (const [key, value] of Object.entries(node.style ?? {})) {
      const problem = checkContainerStyle(key, value);
      if (problem)
        issues.push({
          path: `${path}.style.${key}`,
          message: problem,
          severity: 'error',
        });
    }
  } else if (node.type === 'component') {
    if (
      !node.component ||
      typeof node.component.id !== 'string' ||
      !Number.isInteger(node.component.version) ||
      node.component.version < 1
    )
      issues.push({
        path: `${path}.component`,
        message: 'Component reference {id, version} is required',
        severity: 'error',
      });
    if (node.layout)
      issues.push({
        path: `${path}.layout`,
        message: 'Only containers have a layout',
        severity: 'error',
      });
  } else {
    issues.push({
      path: `${path}.type`,
      message: 'type must be container or component',
      severity: 'error',
    });
  }
}

/** Layout and placement overrides of the md/sm breakpoints. */
export function checkResponsive(
  node: DocNode,
  path: string,
  parentMode: ContainerLayout['mode'],
  issues: Issue[],
) {
  if (!node.responsive) return;
  for (const [breakpoint, override] of Object.entries(node.responsive)) {
    if (breakpoint !== 'md' && breakpoint !== 'sm')
      issues.push({
        path: `${path}.responsive`,
        message: `Unknown breakpoint ${breakpoint}`,
        severity: 'error',
      });
    if (override?.layout)
      checkLayout(
        override.layout,
        `${path}.responsive.${breakpoint}.layout`,
        issues,
      );
    if (override?.placement)
      checkPlacement(
        override.placement,
        parentMode,
        `${path}.responsive.${breakpoint}.placement`,
        issues,
      );
  }
}

/** Props, styles and slotted children of a component instance. */
export function checkComponentInstance(
  node: DocNode,
  path: string,
  nodes: Readonly<Record<NodeId, DocNode>>,
  manifest: ComponentManifest,
  issues: Issue[],
) {
  for (const [name, value] of Object.entries(node.props ?? {})) {
    const spec = manifest.props[name];
    if (!spec) {
      if (!manifest.additionalProps)
        issues.push({
          path: `${path}.props.${name}`,
          message: `Prop "${name}" is not declared by the component`,
          severity: 'warning',
        });
      continue;
    }
    const problem = checkPropValue(spec, value);
    if (problem)
      issues.push({
        path: `${path}.props.${name}`,
        message: `${name} ${problem}`,
        severity: 'error',
      });
  }
  for (const [name, value] of Object.entries(node.style ?? {})) {
    const spec = manifest.styleProps?.[name];
    if (!spec)
      issues.push({
        path: `${path}.style.${name}`,
        message: `Style "${name}" is not declared by the component`,
        severity: 'error',
      });
    else if (typeof value !== 'string' && typeof value !== 'number')
      issues.push({
        path: `${path}.style.${name}`,
        message: 'Invalid style value',
        severity: 'error',
      });
    else if (checkCssValue('color', String(value)))
      issues.push({
        path: `${path}.style.${name}`,
        message: 'Invalid style value',
        severity: 'error',
      });
  }
  const slots = new Set(manifest.slots ?? []);
  for (const child of node.children ?? []) {
    const slot = nodes[child]?.slot ?? 'default';
    if (!slots.has(slot))
      issues.push({
        path: `nodes.${child}.slot`,
        message: `Component has no slot "${slot}"`,
        severity: 'error',
      });
  }
}

/** Tag bindings: shape, mode, expression and target. */
export function checkBindings(
  node: DocNode,
  path: string,
  manifest: ComponentManifest | undefined,
  fragment: boolean | undefined,
  issues: Issue[],
) {
  const bindings = node.bindings ?? {};
  if (typeof bindings !== 'object' || Array.isArray(bindings))
    issues.push({
      path: `${path}.bindings`,
      message: 'bindings must be an object',
      severity: 'error',
    });
  else {
    if (fragment && Object.keys(bindings).length)
      issues.push({
        path: `${path}.bindings`,
        message:
          'Composite components cannot bind tags directly; expose a prop instead',
        severity: 'error',
      });
    for (const [target, binding] of Object.entries(bindings)) {
      const bpath = `${path}.bindings.${target}`;
      if (!binding || typeof binding !== 'object') {
        issues.push({
          path: bpath,
          message: 'Invalid binding',
          severity: 'error',
        });
        continue;
      }
      if (!isUuid(binding.tagId))
        issues.push({
          path: bpath,
          message: 'tagId must be a UUID',
          severity: 'error',
        });
      if (!['read', 'write', 'readwrite'].includes(binding.mode))
        issues.push({
          path: bpath,
          message: 'mode must be read, write or readwrite',
          severity: 'error',
        });
      if (binding.expression !== undefined) {
        const problem =
          typeof binding.expression === 'string'
            ? checkExpression(binding.expression, ['value', 'quality', 'props'])
            : 'expression must be a string';
        if (problem)
          issues.push({
            path: `${bpath}.expression`,
            message: problem,
            severity: 'error',
          });
      }
      const universal = (
        UNIVERSAL_BINDING_TARGETS as readonly string[]
      ).includes(target);
      if (target.startsWith('style.')) {
        const key = target.slice(6);
        if (
          node.type === 'container'
            ? !Object.prototype.hasOwnProperty.call(CONTAINER_STYLE_KEYS, key)
            : manifest && !manifest.styleProps?.[key]
        )
          issues.push({
            path: bpath,
            message: `Style "${key}" cannot be bound`,
            severity: 'error',
          });
      } else if (!universal) {
        if (node.type === 'container')
          issues.push({
            path: bpath,
            message: `Containers can bind only visible, disabled and style.*, not "${target}"`,
            severity: 'error',
          });
        else if (!PROP_NAME_RE.test(target))
          issues.push({
            path: bpath,
            message: 'Invalid binding target',
            severity: 'error',
          });
        else if (manifest) {
          const spec = manifest.props[target];
          if (!spec && !manifest.additionalProps)
            issues.push({
              path: bpath,
              message: `Prop "${target}" is not declared by the component`,
              severity: 'error',
            });
          else if (spec && spec.bindable === false)
            issues.push({
              path: bpath,
              message: `Prop "${target}" is not bindable`,
              severity: 'error',
            });
        }
      }
    }
  }
}

/** Actions: ids, events, types and targets. */
export function checkActions(
  node: DocNode,
  path: string,
  manifest: ComponentManifest | undefined,
  fragment: boolean | undefined,
  actionIds: Set<string>,
  issues: Issue[],
) {
  const actions = node.actions ?? [];
  if (!Array.isArray(actions))
    issues.push({
      path: `${path}.actions`,
      message: 'actions must be an array',
      severity: 'error',
    });
  else {
    if (fragment && actions.length)
      issues.push({
        path: `${path}.actions`,
        message: 'Composite components cannot define actions; instances do',
        severity: 'error',
      });
    if (actions.length > 20)
      issues.push({
        path: `${path}.actions`,
        message: 'At most 20 actions per node',
        severity: 'error',
      });
    const events =
      node.type === 'container'
        ? ['click']
        : manifest
          ? (manifest.events ?? []).map((event) => event.name)
          : undefined;
    for (const [index, action] of actions.entries()) {
      const apath = `${path}.actions[${index}]`;
      if (
        !action ||
        typeof action !== 'object' ||
        typeof action.id !== 'string' ||
        !action.id
      ) {
        issues.push({
          path: apath,
          message: 'Action needs an id',
          severity: 'error',
        });
        continue;
      }
      if (actionIds.has(action.id))
        issues.push({
          path: apath,
          message: 'Duplicate action id',
          severity: 'error',
        });
      actionIds.add(action.id);
      if (
        typeof action.event !== 'string' ||
        (events && !events.includes(action.event))
      )
        issues.push({
          path: apath,
          message: `Event "${String(action.event)}" is not supported by this node`,
          severity: 'error',
        });
      if (
        !['navigate', 'openPopup', 'closePopup', 'writeTag'].includes(
          action.type,
        )
      )
        issues.push({
          path: apath,
          message: `Unknown action type "${String(action.type)}"`,
          severity: 'error',
        });
      if (
        (action.type === 'navigate' || action.type === 'writeTag') &&
        !isUuid(action.target)
      )
        issues.push({
          path: apath,
          message: `${action.type} needs a target id`,
          severity: 'error',
        });
      if (
        action.type === 'openPopup' &&
        (typeof action.target !== 'string' || !action.target)
      )
        issues.push({
          path: apath,
          message: 'openPopup needs a target',
          severity: 'error',
        });
      if (action.type === 'writeTag') {
        const mode = action.config?.mode ?? 'set';
        if (!['set', 'toggle', 'increment'].includes(mode))
          issues.push({
            path: apath,
            message: 'Invalid write mode',
            severity: 'error',
          });
        if (
          mode === 'set' &&
          (action.config?.value === undefined || action.config.value === null)
        )
          issues.push({
            path: apath,
            message: 'Write "set" needs a value',
            severity: 'error',
          });
      }
    }
  }
}
