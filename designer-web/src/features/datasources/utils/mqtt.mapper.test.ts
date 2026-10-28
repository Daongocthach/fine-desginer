import { describe, expect, it } from 'vitest'
import type { Tag } from '@/features/tags/types'
import { mqttTagSchema } from '../schemas/mqtt.schema'
import { emptyMqttTagValues, toCreateMqttTagPayload, toMqttTagFormValues, toUpdateMqttTagPayload } from './mqtt.mapper'

const tag: Tag = {
  id: 't1',
  datasourceId: 'd1',
  externalId: 'plant/line1#speed',
  name: 'Speed',
  address: 'plant/line1',
  dataType: 'NUMBER',
  access: 'READ_WRITE',
  unit: 'rpm',
  config: { displayName: 'Speed', mqtt: { jsonPath: 'speed', writeTopic: 'plant/line1/set', retain: true } },
}

describe('MQTT tag form', () => {
  it('rejects wildcard topics and malformed JSON paths', () => {
    const result = mqttTagSchema.safeParse({
      ...emptyMqttTagValues(),
      name: 'T',
      topic: 'plant/+/temp',
      jsonPath: 'a..b',
    })
    expect(result.error?.issues.map((issue) => `${String(issue.path[0])}:${issue.message}`)).toEqual([
      'topic:mqtt.tag.noWildcards',
      'jsonPath:mqtt.tag.invalidJsonPath',
    ])
  })

  it('round-trips a stored tag', () => {
    const values = toMqttTagFormValues(tag)
    expect(values).toEqual({
      name: 'Speed',
      topic: 'plant/line1',
      dataType: 'NUMBER',
      jsonPath: 'speed',
      access: 'READ_WRITE',
      writeTopic: 'plant/line1/set',
      retain: true,
      unit: 'rpm',
    })
    expect(toUpdateMqttTagPayload(values, tag)).toEqual({
      name: 'Speed',
      address: 'plant/line1',
      dataType: 'NUMBER',
      access: 'READ_WRITE',
      unit: 'rpm',
      metadata: { displayName: 'Speed', mqtt: { jsonPath: 'speed', writeTopic: 'plant/line1/set', retain: true } },
    })
  })

  it('drops write settings from a read-only tag', () => {
    expect(
      toCreateMqttTagPayload({ ...toMqttTagFormValues(tag), access: 'READ', jsonPath: '', unit: ' ' }, 'p1', 'd1'),
    ).toEqual({
      projectId: 'p1',
      datasourceId: 'd1',
      externalId: 'plant/line1',
      name: 'Speed',
      address: 'plant/line1',
      dataType: 'NUMBER',
      access: 'READ',
      unit: undefined,
      metadata: { mqtt: {} },
    })
  })
})
