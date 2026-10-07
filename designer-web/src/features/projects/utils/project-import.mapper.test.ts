import { describe, expect, it } from 'vitest'
import { CREATE_DATASOURCE, UNMAPPED_DATASOURCE } from '../schemas/project-import.schema'
import type { ProjectImportPreview } from '../types'
import { toProjectImportFormValues, toProjectImportPayload } from './project-import.mapper'

const preview = {
  importId: 'i1',
  project: { name: 'Line 1' },
  datasources: [
    { id: 'd1', name: 'PLC', type: 'OPC_UA', tagCount: 3 },
    { id: 'd2', name: 'Meter', type: 'OPC_UA', tagCount: 1 },
  ],
} as ProjectImportPreview

describe('project import mapper', () => {
  it('starts from the package name and creates every connection in the new project', () => {
    expect(toProjectImportFormValues(preview)).toEqual({
      name: 'Line 1',
      code: '',
      mappings: { d1: CREATE_DATASOURCE, d2: CREATE_DATASOURCE },
    })
  })

  it('sends every connection explicitly: created, or null when left unconfigured', () => {
    expect(
      toProjectImportPayload({
        name: '  Copy ',
        code: '',
        mappings: { d1: CREATE_DATASOURCE, d2: UNMAPPED_DATASOURCE },
      }),
    ).toEqual({
      name: 'Copy',
      datasourceMappings: [
        { sourceId: 'd1', createConnection: true },
        { sourceId: 'd2', targetId: null },
      ],
    })
    expect(toProjectImportPayload({ name: 'Copy', code: 'L1', mappings: {} })).toMatchObject({ code: 'L1' })
  })
})
