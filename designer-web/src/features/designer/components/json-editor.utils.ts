export type JsonEditorDocument = unknown

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateWidgetList(value: unknown, path: string) {
  if (!Array.isArray(value)) return [`${path} phải là một danh sách widget.`]

  const errors: string[] = []
  value.forEach((widget, index) => {
    const widgetPath = `${path}[${index}]`
    if (!isRecord(widget)) {
      errors.push(`${widgetPath} phải là một object.`)
      return
    }

    if (typeof widget.type !== 'string' || widget.type.trim() === '') {
      errors.push(`${widgetPath}.type là bắt buộc.`)
    }

    for (const field of ['x', 'y', 'width', 'height']) {
      if (field in widget && typeof widget[field] !== 'number') {
        errors.push(`${widgetPath}.${field} phải là số.`)
      }
    }
  })

  return errors
}

/** Lightweight structural validation; extra schema fields remain allowed. */
export function validateDesignerJson(document: JsonEditorDocument) {
  if (Array.isArray(document)) return validateWidgetList(document, 'root')
  if (!isRecord(document)) return ['JSON gốc phải là một object hoặc danh sách widget.']

  const errors: string[] = []
  if ('widgets' in document) errors.push(...validateWidgetList(document.widgets, 'widgets'))
  else errors.push('widgets là bắt buộc và phải là một danh sách.')

  const screen = document.screen
  if (screen !== undefined) {
    if (!isRecord(screen)) {
      errors.push('screen phải là một object.')
    } else if ('widgets' in screen) {
      errors.push(...validateWidgetList(screen.widgets, 'screen.widgets'))
    }
  }

  return errors
}
