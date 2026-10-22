import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { glossaryAttachPatch, withGlossaryToken } from './glossary-token.utils'
import { glossaryTokensOutsidePlaceholders } from './text-template-editor.utils'

const yes = { vi: 'Có', en: 'Yes' }

function widget(type: string, config: DesignerWidget['config'], bindings: DesignerWidget['bindings'] = []) {
  return { id: 'w1', type, config, bindings } as DesignerWidget
}

describe('withGlossaryToken', () => {
  it('replaces an empty text or one that is a text of the term', () => {
    expect(withGlossaryToken('', 'yes', yes)).toBe('{t.yes}')
    expect(withGlossaryToken(' yes ', 'yes', yes)).toBe('{t.yes}')
  })

  it('appends the token to other text, once', () => {
    expect(withGlossaryToken('{t.alarm}', 'yes', yes)).toBe('{t.alarm} {t.yes}')
    expect(withGlossaryToken('Alarm: ', 'yes', yes)).toBe('Alarm: {t.yes}')
    expect(withGlossaryToken('{t.alarm} {t.yes}', 'yes', yes)).toBeNull()
  })
})

describe('glossaryAttachPatch', () => {
  it('writes into the template of a text widget', () => {
    const result = glossaryAttachPatch(
      widget('TEXT', { textTemplate: { version: 1, source: '{t.alarm}', variables: [] } }),
      'yes',
      yes,
    )
    expect(result).toEqual({ patch: { textTemplate: { version: 1, source: '{t.alarm} {t.yes}', variables: [] } } })
  })

  it('uses the first text key of other widgets', () => {
    expect(glossaryAttachPatch(widget('BUTTON', { text: 'Yes', color: 'red' }), 'yes', yes)).toEqual({
      patch: { text: '{t.yes}' },
    })
    expect(glossaryAttachPatch(widget('INPUT', { label: 'Mode' }), 'yes', yes)).toEqual({
      patch: { label: 'Mode {t.yes}' },
    })
  })

  it('reports why nothing was attached', () => {
    expect(glossaryAttachPatch(widget('GAUGE', { min: 0 }), 'yes', yes)).toEqual({ reason: 'noText' })
    expect(glossaryAttachPatch(widget('BUTTON', { text: '{t.yes}' }), 'yes', yes)).toEqual({ reason: 'already' })
  })
})

describe('glossaryTokensOutsidePlaceholders', () => {
  it('skips text inside tag placeholders', () => {
    expect(glossaryTokensOutsidePlaceholders('{t.alarm} {{temp}}').map((token) => token.key)).toEqual(['alarm'])
    expect(glossaryTokensOutsidePlaceholders('{{t.alarm}}')).toEqual([])
  })
})
