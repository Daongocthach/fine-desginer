import { MqttConfigError, normalizeMqttConfig } from './mqtt-config';
import { decodeMqttValue, encodeMqttWrite } from './mqtt-payload';
import {
  MqttTagError,
  mqttPointOf,
  mqttValueKey,
  normalizeMqttTag,
  parseMqttValueKey,
} from './mqtt-tag';

const payload = (text: string) => Buffer.from(text);

describe('normalizeMqttConfig', () => {
  it('keeps the broker URL, defaults and optional credentials', () => {
    expect(
      normalizeMqttConfig({
        endpoint: ' mqtt://broker.local:1883 ',
        username: ' plant ',
        password: ' secret ',
      }),
    ).toEqual({
      configVersion: 1,
      endpoint: 'mqtt://broker.local:1883',
      username: 'plant',
      password: ' secret ',
      qos: 0,
      connectTimeoutMs: 5000,
    });
    expect(normalizeMqttConfig({ endpoint: '10.0.0.5:1883' }).endpoint).toBe(
      'mqtt://10.0.0.5:1883',
    );
  });

  it.each([
    [{}, 'endpoint'],
    [{ endpoint: 'http://broker:80' }, 'endpoint'],
    [{ endpoint: 'mqtt://user:pw@broker' }, 'endpoint'],
    [{ endpoint: 'mqtt://broker', qos: 2 }, 'qos'],
    [{ endpoint: 'mqtt://broker', connectTimeoutMs: 10 }, 'connectTimeoutMs'],
  ])('rejects %j', (raw, field) => {
    expect(() => normalizeMqttConfig(raw)).toThrow(MqttConfigError);
    try {
      normalizeMqttConfig(raw);
    } catch (error) {
      expect((error as MqttConfigError).field).toBe(field);
    }
  });
});

describe('normalizeMqttTag', () => {
  it('normalizes topic, type, access and settings', () => {
    expect(
      normalizeMqttTag({
        address: ' plant/line1 ',
        dataType: 'number',
        access: 'read_write',
        metadata: {
          displayName: 'Speed',
          mqtt: { jsonPath: 'data.speed', writeTopic: 'plant/line1/set' },
        },
      }),
    ).toEqual({
      address: 'plant/line1',
      dataType: 'NUMBER',
      access: 'READ_WRITE',
      externalId: 'plant/line1#data.speed',
      config: {
        displayName: 'Speed',
        mqtt: { jsonPath: 'data.speed', writeTopic: 'plant/line1/set' },
      },
    });
  });

  it.each([
    [{ address: 'plant/+/temp', dataType: 'NUMBER' }, 'address'],
    [{ address: 'plant/#', dataType: 'NUMBER' }, 'address'],
    [{ address: 'a', dataType: 'FLOAT' }, 'dataType'],
    [{ address: 'a', dataType: 'BOOL', access: 'ALL' }, 'access'],
    [
      {
        address: 'a',
        dataType: 'BOOL',
        metadata: { mqtt: { jsonPath: 'a..b' } },
      },
      'jsonPath',
    ],
    [
      {
        address: 'a',
        dataType: 'BOOL',
        metadata: { mqtt: { writeTopic: 'a/#' } },
      },
      'writeTopic',
    ],
  ])('rejects %j', (input, field) => {
    try {
      normalizeMqttTag(input);
      throw new Error('expected an error');
    } catch (error) {
      expect(error).toBeInstanceOf(MqttTagError);
      expect((error as MqttTagError).field).toBe(field);
    }
  });
});

describe('MQTT value keys', () => {
  it('round-trips type, JSON path and a topic containing "|"', () => {
    const point = mqttPointOf({
      address: 'a|b/c',
      dataType: 'NUMBER',
      config: { mqtt: { jsonPath: 'x.y' } },
    });
    const key = mqttValueKey(point);
    expect(key).toBe('mq|NUMBER|x.y|a|b/c');
    expect(parseMqttValueKey(key)).toEqual({
      topic: 'a|b/c',
      dataType: 'NUMBER',
      jsonPath: 'x.y',
    });
    expect(parseMqttValueKey('mq|invalid|tag-id')).toBeNull();
  });
});

describe('decodeMqttValue', () => {
  it.each([
    ['23.5', 'NUMBER', undefined, 23.5],
    ['ON', 'BOOL', undefined, true],
    ['0', 'BOOL', undefined, false],
    ['hello', 'STRING', undefined, 'hello'],
    ['{"a":1}', 'JSON', undefined, { a: 1 }],
    ['{"data":{"speed":42}}', 'NUMBER', 'data.speed', 42],
    ['{"values":[1,2,3]}', 'NUMBER', 'values.1', 2],
    ['{"data":{"on":true}}', 'STRING', 'data', '{"on":true}'],
  ] as const)('reads %s as %s (%s)', (text, dataType, jsonPath, value) => {
    expect(decodeMqttValue(payload(text), dataType, jsonPath)).toEqual({
      value,
      quality: 'GOOD',
    });
  });

  it('reports payloads that do not fit', () => {
    expect(decodeMqttValue(payload('abc'), 'NUMBER')).toEqual({
      value: null,
      quality: 'BAD_INVALID_VALUE',
    });
    expect(decodeMqttValue(payload('not json'), 'NUMBER', 'a')).toEqual({
      value: null,
      quality: 'BAD_INVALID_VALUE',
    });
    expect(decodeMqttValue(payload('{"b":1}'), 'NUMBER', 'a')).toEqual({
      value: null,
      quality: 'BAD_NOT_FOUND',
    });
  });
});

describe('encodeMqttWrite', () => {
  it('writes text, or an object with the JSON path', () => {
    expect(encodeMqttWrite(42, 'NUMBER')).toBe('42');
    expect(encodeMqttWrite('1', 'BOOL')).toBe('true');
    expect(encodeMqttWrite(42, 'NUMBER', 'data.setpoint')).toBe(
      '{"data":{"setpoint":42}}',
    );
    expect(encodeMqttWrite('{"mode":"auto"}', 'JSON')).toBe('{"mode":"auto"}');
  });

  it('rejects a value that does not fit the type', () => {
    expect(() => encodeMqttWrite('fast', 'NUMBER')).toThrow(
      'Value does not fit data type NUMBER',
    );
  });
});
