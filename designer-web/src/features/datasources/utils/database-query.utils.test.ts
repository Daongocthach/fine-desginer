import { describe, expect, it } from 'vitest'
import { databaseCellTag } from './database-query.utils'

describe('databaseCellTag', () => {
  it('encodes slashes in keys and columns and sanitizes names', () => {
    expect(databaseCellTag('furnace', 'L/1', { key: 'temp/a', name: 'Temp', type: 'number' })).toEqual({
      address: 'L%2F1/temp%2Fa',
      externalId: 'L%2F1/temp%2Fa',
      name: 'furnace.L_1.temp_a',
      dataType: 'Double',
      access: 'READ',
    })
  })
  it('uses single row addresses and project data types', () => {
    expect(databaseCellTag('furnace', '', { key: 'run', name: 'Run', type: 'boolean' })).toMatchObject({
      address: '/run',
      name: 'furnace.run',
      dataType: 'Boolean',
    })
    expect(databaseCellTag('furnace', '', { key: 'date', name: 'Date', type: 'datetime' }).dataType).toBe('String')
  })
})
