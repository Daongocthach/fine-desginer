import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/services/api'
import {
  browseOpcUa,
  createDatasource,
  deleteDatasource,
  getDatasourceUsage,
  listProjectDatasources,
  readOpcUaNodes,
  testDatasourceConnection,
  updateDatasource,
} from './datasource.service'

vi.mock('@/services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/api')>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

describe('datasource service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('scopes every connection route by the project', async () => {
    await listProjectDatasources('p1')
    await getDatasourceUsage('p1', 'ds-1')
    await createDatasource('p1', { name: 'A', externalId: 'a', type: 'OPC_UA' })
    await updateDatasource('p1', 'ds-1', { name: 'B' })
    await deleteDatasource('p1', 'ds-1', true)
    await testDatasourceConnection('p1', 'ds-1')
    await browseOpcUa('p1', 'ds-1', { nodeId: 'ns=0;i=85' })
    await readOpcUaNodes('p1', 'ds-1', ['n1'])
    const paths = [
      ...vi.mocked(api.get).mock.calls,
      ...vi.mocked(api.post).mock.calls,
      ...vi.mocked(api.patch).mock.calls,
      ...vi.mocked(api.delete).mock.calls,
    ].map(([path]) => path as string)
    expect(paths).toHaveLength(8)
    for (const path of paths) expect(path.startsWith('/projects/p1/datasources')).toBe(true)
    expect(api.delete).toHaveBeenCalledWith('/projects/p1/datasources/ds-1?force=true')
  })
})
