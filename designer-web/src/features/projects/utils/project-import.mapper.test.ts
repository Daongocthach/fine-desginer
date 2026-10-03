import { describe, expect, it } from 'vitest'
import { UNMAPPED_DATASOURCE } from '../schemas/project-import.schema'
import type { ProjectImportPreview } from '../types'
import { toProjectImportFormValues, toProjectImportPayload } from './project-import.mapper'

const preview = {
  importId: 'i1',
  project: { name: 'Line 1' },
  datasources: [
    { id: 'd1', name: 'PLC', type: 'OPC_UA', tagCount: 3, suggestedTargetId: 't1' },
    { id: 'd2', name: 'Meter', type: 'OPC_UA', tagCount: 1, suggestedTargetId: null },
  ],
} as ProjectImportPreview

describe('project import mapper', () => {
  it('starts from the package name and the suggested connections', () => {
    expect(toProjectImportFormValues(preview)).toEqual({
      name: 'Line 1',
      code: '',
      mappings: { d1: 't1', d2: UNMAPPED_DATASOURCE },
    })
  })

  it('sends every connection explicitly, null when left unconfigured', () => {
    expect(
      toProjectImportPayload({ name: '  Copy ', code: '', mappings: { d1: 't1', d2: UNMAPPED_DATASOURCE } }),
    ).toEqual({
      name: 'Copy',
      datasourceMappings: [
        { sourceId: 'd1', targetId: 't1' },
        { sourceId: 'd2', targetId: null },
      ],
    })
    expect(toProjectImportPayload({ name: 'Copy', code: 'L1', mappings: {} })).toMatchObject({ code: 'L1' })
  })
})
