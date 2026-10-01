import i18n from '@/i18n/config'

export type JsonEditorDocument = unknown

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Messages are translated at call time so they follow the current UI language.
function validateWidgetList(value: unknown, path: string) {
  if (!Array.isArray(value)) return [i18n.t('designer.jsonEditor.errors.mustBeWidgetList', { path })]

  const errors: string[] = []
  value.forEach((widget, index) => {
    const widgetPath = `${path}[${index}]`
    if (!isRecord(widget)) {
      errors.push(i18n.t('designer.jsonEditor.errors.mustBeObject', { path: widgetPath }))
      return
    }

    if (typeof widget.type !== 'string' || widget.type.trim() === '') {
      errors.push(i18n.t('designer.jsonEditor.errors.required', { path: `${widgetPath}.type` }))
    }

    for (const field of ['x', 'y', 'width', 'height']) {
      if (field in widget && typeof widget[field] !== 'number') {
        errors.push(i18n.t('designer.jsonEditor.errors.mustBeNumber', { path: `${widgetPath}.${field}` }))
      }
    }
  })

  return errors
}

/** Lightweight structural validation; extra schema fields remain allowed. */
export function validateDesignerJson(document: JsonEditorDocument) {
  if (Array.isArray(document)) return validateWidgetList(document, 'root')
  if (!isRecord(document)) return [i18n.t('designer.jsonEditor.errors.rootInvalid')]

  const errors: string[] = []
  if ('widgets' in document) errors.push(...validateWidgetList(document.widgets, 'widgets'))
  else errors.push(i18n.t('designer.jsonEditor.errors.widgetsRequired'))

  const screen = document.screen
  if (screen !== undefined) {
    if (!isRecord(screen)) {
      errors.push(i18n.t('designer.jsonEditor.errors.mustBeObject', { path: 'screen' }))
    } else if ('widgets' in screen) {
      errors.push(...validateWidgetList(screen.widgets, 'screen.widgets'))
    }
  }

  return errors
}
