import { describe, expect, it } from 'vitest'
import { createAction } from './event-actions-editor.utils'

describe('createAction KEY', () => {
  it('starts a KEY action on Enter', () => {
    expect(createAction('NOTIFY', 'KEY', []).config).toMatchObject({ key: 'Enter', tone: 'info' })
  })

  it('leaves other events without a key', () => {
    expect(createAction('NOTIFY', 'CLICK', []).config).not.toHaveProperty('key')
  })
})
