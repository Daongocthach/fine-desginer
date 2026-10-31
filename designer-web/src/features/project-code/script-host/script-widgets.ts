/**
 * Properties scripts set on widgets (`ctx.widget('Pump 1').set({...})`),
 * keyed by the target the script named: a widget id or a widget name (every
 * widget of that name). They override the widget's config and bound values
 * until `reset()` or until the screen closes.
 */
export type ScriptWidgetProps = Readonly<Record<string, unknown>>

/** Config keys that hold code or tag references: a script never replaces them. */
const BLOCKED_PROPS = /^(html|script|bindings$|actions$|tagMap$)/

const MAX_PROPS = 50

/** The props of `props` a script may set (JSON values, not code or references). */
export function allowedWidgetProps(props: unknown): Record<string, unknown> {
  if (!props || typeof props !== 'object' || Array.isArray(props)) return {}
  return Object.fromEntries(
    Object.entries(props as Record<string, unknown>)
      .filter(([key]) => !BLOCKED_PROPS.test(key))
      .slice(0, MAX_PROPS),
  )
}

/** Next map after a script set (`props`) or reset (`null`) the props of `target`. */
export function withWidgetProps(
  current: ReadonlyMap<string, ScriptWidgetProps>,
  target: string,
  props: Record<string, unknown> | null,
): ReadonlyMap<string, ScriptWidgetProps> {
  const next = new Map(current)
  if (props === null) next.delete(target)
  else next.set(target, { ...current.get(target), ...props })
  return next
}

/** Props of one widget: those set by name, then those set by id (more specific wins). */
export function widgetPropsOf(
  map: ReadonlyMap<string, ScriptWidgetProps>,
  widget: { id: string; name?: string | null },
): ScriptWidgetProps | undefined {
  const byName = widget.name ? map.get(widget.name) : undefined
  const byId = map.get(widget.id)
  if (!byName) return byId
  return byId ? { ...byName, ...byId } : byName
}

/** `text` and `visible` are handled by the renderer; the rest overrides the widget config. */
export function splitWidgetProps(props: ScriptWidgetProps | undefined): {
  text?: string
  visible?: unknown
  config: Record<string, unknown>
} {
  const config: Record<string, unknown> = { ...props }
  delete config.text
  delete config.visible
  return { text: typeof props?.text === 'string' ? props.text : undefined, visible: props?.visible, config }
}
