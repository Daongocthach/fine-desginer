import { describe, expect, it } from 'vitest'
import { createConnectionSchema } from '../schemas'
import type { Datasource } from '../types'
import { toConnectionFormValues, toCreateDatasourcePayload, toUpdateDatasourcePayload } from './connection.mapper'

/** Fields only MQTT uses, left empty. */
const noBroker = {
  username: '',
  password: '',
  qos: '0',
  clientId: '',
  persistentSession: false,
  willTopic: '',
  willPayload: 'offline',
  willRetain: false,
} as const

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
    const result = schema.parse({
      protocol: 'MQTT',
      name: '  Broker  ',
      endpoint: ' mqtt://broker:1883 ',
      ...noBroker,
      username: ' plant ',
    })
    expect(result).toEqual({
      ...noBroker,
      protocol: 'MQTT',
      name: 'Broker',
      endpoint: 'mqtt://broker:1883',
      username: 'plant',
    })
  })

  it('rejects names and endpoints already used by another connection', () => {
    const result = schema.safeParse({
      protocol: 'OPC_UA',
      name: ' line 1 ',
      endpoint: 'opc.tcp://plc-1:4840/FINE',
      ...noBroker,
    })
    expect(result.success).toBe(false)
    const messages = result.error?.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`)
    expect(messages).toEqual(
      expect.arrayContaining(['name:connections.form.duplicateName', 'endpoint:connections.form.duplicateEndpoint']),
    )
  })

  it('allows the edited connection to keep its own name and endpoint', () => {
    const editSchema = createConnectionSchema([])
    expect(
      editSchema.safeParse({ protocol: 'OPC_UA', name: 'Line 1', endpoint: 'opc.tcp://plc-1:4840', ...noBroker })
        .success,
    ).toBe(true)
  })

  it('requires an endpoint with a scheme and limits the name length', () => {
    const result = schema.safeParse({
      protocol: 'TCP_IP',
      name: 'x'.repeat(151),
      endpoint: 'localhost:9000',
      ...noBroker,
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['name', 'endpoint'])
  })
})

describe('connection payload mapping', () => {
  it('adds anonymous security only to new OPC UA connections', () => {
    expect(
      toCreateDatasourcePayload(
        { protocol: 'OPC_UA', name: 'Line 2', endpoint: 'opc.tcp://plc-2:4840', ...noBroker },
        1000,
      ),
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
  })

  it('sends the broker login and QoS of MQTT connections, the password only when typed', () => {
    expect(
      toCreateDatasourcePayload(
        {
          ...noBroker,
          protocol: 'MQTT',
          name: 'Broker',
          endpoint: 'mqtt://b:1883',
          username: ' plant ',
          password: 's3',
          qos: '1',
        },
        5,
      ).config,
    ).toEqual({
      endpoint: 'mqtt://b:1883',
      username: 'plant',
      password: 's3',
      qos: 1,
      clientId: '',
      cleanSession: true,
      will: null,
    })
    expect(
      toUpdateDatasourcePayload({ protocol: 'MQTT', name: 'Broker', endpoint: 'mqtt://b:1883', ...noBroker }),
    ).toEqual({
      name: 'Broker',
      config: { endpoint: 'mqtt://b:1883', username: '', qos: 0, clientId: '', cleanSession: true, will: null },
    })
  })

  it('never sends the protocol when editing', () => {
    expect(
      toUpdateDatasourcePayload({ protocol: 'TCP_IP', name: 'Gateway', endpoint: 'tcp://g:9000', ...noBroker }),
    ).toEqual({
      name: 'Gateway',
      config: { endpoint: 'tcp://g:9000' },
    })
  })

  it('prefills the form from the edited connection or the protocol defaults', () => {
    expect(toConnectionFormValues(existing[0], 'MQTT')).toEqual({
      protocol: 'OPC_UA',
      name: 'Line 1',
      endpoint: 'opc.tcp://PLC-1:4840/FINE/',
      ...noBroker,
    })
    expect(toConnectionFormValues(null, 'MQTT')).toEqual({
      protocol: 'MQTT',
      name: 'MQTT Broker',
      endpoint: 'mqtt://localhost:1883',
      ...noBroker,
    })
    // The stored password is never shown; the user name and QoS are.
    expect(
      toConnectionFormValues(
        { ...existing[0], type: 'MQTT', config: { endpoint: 'mqtt://b', username: 'plant', qos: 1 } },
        'MQTT',
      ),
    ).toEqual({ ...noBroker, protocol: 'MQTT', name: 'Line 1', endpoint: 'mqtt://b', username: 'plant', qos: '1' })
  })

  it('sends the client ID, persistent session and Last Will of MQTT connections', () => {
    const config = toUpdateDatasourcePayload({
      ...noBroker,
      protocol: 'MQTT',
      name: 'Broker',
      endpoint: 'mqtt://b',
      clientId: ' fine-1 ',
      persistentSession: true,
      willTopic: 'fine/status',
      willRetain: true,
    }).config
    expect(config).toMatchObject({
      clientId: 'fine-1',
      cleanSession: false,
      will: { topic: 'fine/status', payload: 'offline', retain: true },
    })
    expect(
      toConnectionFormValues(
        {
          ...existing[0],
          type: 'MQTT',
          config: {
            endpoint: 'mqtt://b',
            clientId: 'fine-1',
            cleanSession: false,
            will: { topic: 'x', payload: 'down' },
          },
        },
        'MQTT',
      ),
    ).toMatchObject({ clientId: 'fine-1', persistentSession: true, willTopic: 'x', willPayload: 'down' })
  })

  it('needs a client ID for a persistent session', () => {
    const result = createConnectionSchema([]).safeParse({
      ...noBroker,
      protocol: 'MQTT',
      name: 'Broker',
      endpoint: 'mqtt://b',
      persistentSession: true,
    })
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['clientId'])
  })
})
