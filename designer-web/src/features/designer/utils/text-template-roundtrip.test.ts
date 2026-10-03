import { describe, expect, it } from 'vitest'
import type { SavedScreenDesign } from '@/features/screens/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { localizeWidgets } from '@/features/projects/utils/project-localization.utils'
import type { WidgetTranslation } from '@/features/projects/types'
import { toSavedDesignWidgets, toSaveScreenDesignPayload } from './design-payload.utils'
import { createSymbolDefinition, instantiateSymbol } from './symbol.utils'
import { duplicateWidgetInputs, pasteWidgetInputs } from './widget-clipboard.utils'

const textTemplate = {
  version: 1,
  source: 'Nhiệt độ: {{temp | fixed:1}} °C',
  variables: [{ alias: 'temp', tagId: 'tag-1' }],
}

const widget: DesignerWidget = {
  id: 'w1',
  type: 'TEXT',
  name: 'Temp',
  x: 0,
  y: 0,
  width: 100,
  height: 30,
  rotation: 0,
  zIndex: 0,
  config: { fontSize: 14, textTemplate },
  bindings: [],
  actions: [],
}

describe('text template round trips', () => {
  it('survives the save payload and the saved response', () => {
    const payload = toSaveScreenDesignPayload(null, [widget])
    expect(payload.widgets[0].config).toEqual({ fontSize: 14, textTemplate })
    const saved = { widgets: [{ ...payload.widgets[0], ...widget }] } as unknown as SavedScreenDesign
    expect(toSavedDesignWidgets(saved, 's1')[0].config.textTemplate).toEqual(textTemplate)
  })

  it('is copied (not shared) by paste and duplicate', () => {
    const [pasted] = pasteWidgetInputs([widget], [widget], 10, 's1')
    const [duplicated] = duplicateWidgetInputs([widget], ['w1'], 10, 's1')
    for (const copy of [pasted, duplicated]) {
      expect(copy.config?.textTemplate).toEqual(textTemplate)
      expect(copy.config?.textTemplate).not.toBe(textTemplate)
    }
  })

  it('is kept by symbols and retargeted to the tag of a generated copy', () => {
    const source = { ...widget, config: { textTemplate: { ...textTemplate, source: '{{tag.name}}: {{temp}}' } } }
    const definition = createSymbolDefinition([source], ['w1'])!
    const [plain] = instantiateSymbol(definition, { x: 0, y: 0 }, 's1', 0)
    expect(plain.config?.textTemplate).toEqual(source.config.textTemplate)
    const [copy] = instantiateSymbol(definition, { x: 0, y: 0 }, 's1', 0, {
      tag: { id: 'tag-9', name: 'Lò {{1}}', address: 'a', unit: null },
    })
    expect(copy.config?.textTemplate).toEqual({
      version: 1,
      source: 'Lò \\{{1}}: {{temp}}',
      variables: [{ alias: 'temp', tagId: 'tag-9' }],
    })
    // The template already reads a tag: no extra `text` binding is added.
    expect(copy.bindings).toEqual([])
  })

  it('applies a translated template source for another locale', () => {
    const translations = [
      { widgetId: 'w1', locale: 'en', property: 'textTemplate.source', value: 'Temperature: {{temp | fixed:1}} °C' },
    ] as WidgetTranslation[]
    const [localized] = localizeWidgets([widget], translations, 'en', 'vi')
    expect(localized.config.textTemplate).toEqual({ ...textTemplate, source: 'Temperature: {{temp | fixed:1}} °C' })
    expect(widget.config.textTemplate).toBe(textTemplate)
  })
})
