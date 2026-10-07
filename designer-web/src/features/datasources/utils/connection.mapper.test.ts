import { describe, expect, it } from 'vitest'
import { createConnectionSchema } from '../schemas'
import type { Datasource } from '../types'
import { toConnectionFormValues, toCreateDatasourcePayload, toUpdateDatasourcePayload } from './connection.mapper'

const existing: Datasource[] = [
  {
    id: 'ds-1',
    projectId: 'p1',
    externalId: 'opc_ua-1',
    name: 'Line 1',
    type: 'OPC_UA',
    config: { endpoint: 'opc.tcp://PLC-1:4840/FINE/' },
  },
]

describe('connection form schema', () => {
  const schema = createConnectionSchema(existing)

  it('trims values and accepts a unique connection', () => {
    const result = schema.parse({ protocol: 'MQTT', name: '  Broker  ', endpoint: ' mqtt://broker:1883 ' })
    expect(result).toEqual({ protocol: 'MQTT', name: 'Broker', endpoint: 'mqtt://broker:1883' })
  })

  it('rejects names and endpoints already used by another connection', () => {
    const result = schema.safeParse({ protocol: 'OPC_UA', name: ' line 1 ', endpoint: 'opc.tcp://plc-1:4840/FINE' })
    expect(result.success).toBe(false)
    const messages = result.error?.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`)
    expect(messages).toEqual(
      expect.arrayContaining(['name:connections.form.duplicateName', 'endpoint:connections.form.duplicateEndpoint']),
    )
  })

  it('allows the edited connection to keep its own name and endpoint', () => {
    const editSchema = createConnectionSchema([])
    expect(editSchema.safeParse({ protocol: 'OPC_UA', name: 'Line 1', endpoint: 'opc.tcp://plc-1:4840' }).success).toBe(
      true,
    )
  })

  it('requires an endpoint with a scheme and limits the name length', () => {
    const result = schema.safeParse({ protocol: 'TCP_IP', name: 'x'.repeat(151), endpoint: 'localhost:9000' })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['name', 'endpoint'])
  })
})

describe('connection payload mapping', () => {
  it('adds anonymous security only to new OPC UA connections', () => {
    expect(
      toCreateDatasourcePayload({ protocol: 'OPC_UA', name: 'Line 2', endpoint: 'opc.tcp://plc-2:4840' }, 1000),
    ).toEqual({
      name: 'Line 2',
      externalId: 'opc_ua-1000',
      type: 'OPC_UA',
      config: {
        endpoint: 'opc.tcp://plc-2:4840',
        securityMode: 'None',
        securityPolicy: 'None',
        authentication: { type: 'anonymous' },
      },
    })
    expect(
      toCreateDatasourcePayload({ protocol: 'MQTT', name: 'Broker', endpoint: 'mqtt://b:1883' }, 5).config,
    ).toEqual({
      endpoint: 'mqtt://b:1883',
    })
  })

  it('never sends the protocol when editing', () => {
    expect(toUpdateDatasourcePayload({ protocol: 'MQTT', name: 'Broker', endpoint: 'mqtt://b:1883' })).toEqual({
      name: 'Broker',
      config: { endpoint: 'mqtt://b:1883' },
    })
  })

  it('prefills the form from the edited connection or the protocol defaults', () => {
    expect(toConnectionFormValues(existing[0], 'MQTT')).toEqual({
      protocol: 'OPC_UA',
      name: 'Line 1',
      endpoint: 'opc.tcp://PLC-1:4840/FINE/',
    })
    expect(toConnectionFormValues(null, 'MQTT')).toEqual({
      protocol: 'MQTT',
      name: 'MQTT Broker',
      endpoint: 'mqtt://localhost:1883',
    })
  })
})
