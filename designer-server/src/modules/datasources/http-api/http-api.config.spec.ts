import { HttpApiDriver } from '../drivers/http-api.driver';

describe('HTTP_API normalizeConfig', () => {
  const driver = new HttpApiDriver();
  const url = 'http://factory.local/api?area=x9';
  it('normalizes defaults, GET body and clamps polling', () => {
    expect(driver.normalizeConfig('', { url, body: 'ignored' })).toEqual({
      url,
      method: 'GET',
      headers: {},
      bodyType: 'raw',
      body: null,
      formFields: [],
      rowsPath: '',
      keyColumn: null,
      pollIntervalMs: 5000,
      description: '',
    });
    expect(
      driver.normalizeConfig('', { url, pollIntervalMs: 1 }).pollIntervalMs,
    ).toBe(1000);
    expect(
      driver.normalizeConfig('', { url, pollIntervalMs: 999999 })
        .pollIntervalMs,
    ).toBe(60000);
    expect(
      driver.normalizeConfig('', { url, pollIntervalMs: NaN }).pollIntervalMs,
    ).toBe(5000);
  });
  it.each([
    'ftp://host/a',
    'file:///tmp/a',
    'javascript:alert(1)',
    '/relative',
    'bad',
  ])('rejects URL %s', (url) => {
    expect(() => driver.normalizeConfig('', { url })).toThrow('Invalid URL');
  });
  it('preserves POST body verbatim and ordinary authorization headers', () => {
    expect(
      driver.normalizeConfig('', {
        url,
        method: 'POST',
        body: 'raw text',
        headers: {
          Authorization: 'Bearer example',
          'Content-Type': 'text/plain',
        },
      }),
    ).toMatchObject({
      body: 'raw text',
      headers: { Authorization: 'Bearer example' },
    });
    expect(driver.configHasSecrets).toBe(false);
    expect(driver.endpointKey()).toBeNull();
  });
  it.each([
    { 'bad header': 'a' },
    { X: 'a\nb' },
    { X: 1 },
    [],
    Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`X-${i}`, 'a'])),
  ])('rejects invalid headers %p', (headers) => {
    expect(() => driver.normalizeConfig('', { url, headers })).toThrow(
      'Invalid headers',
    );
  });
  it('accepts PUT and DELETE and keeps their body', () => {
    expect(
      driver.normalizeConfig('', { url, method: 'PUT', body: '{"a":1}' }),
    ).toMatchObject({ method: 'PUT', body: '{"a":1}' });
    expect(
      driver.normalizeConfig('', { url, method: 'DELETE', body: 'x' }),
    ).toMatchObject({ method: 'DELETE', body: 'x' });
  });
  it('keeps the description and limits it to 500 characters', () => {
    expect(
      driver.normalizeConfig('', { url, description: 'Lấy sản phẩm' })
        .description,
    ).toBe('Lấy sản phẩm');
    expect(() =>
      driver.normalizeConfig('', { url, description: 'x'.repeat(501) }),
    ).toThrow('Invalid description');
    expect(() => driver.normalizeConfig('', { url, description: 5 })).toThrow(
      'Invalid description',
    );
  });
  it('accepts placeholders in the URL but still rejects other schemes', () => {
    expect(
      driver.normalizeConfig('', { url: 'http://{{host}}/api/{{ id }}' }).url,
    ).toBe('http://{{host}}/api/{{ id }}');
    expect(() =>
      driver.normalizeConfig('', { url: 'ftp://{{host}}/a' }),
    ).toThrow('Invalid URL');
  });
  it('rejects unknown methods', () => {
    expect(() => driver.normalizeConfig('', { url, method: 'PATCH' })).toThrow(
      'Invalid method',
    );
  });
  it.each([{ body: 5 }, { rowsPath: 1 }, { keyColumn: '' }])(
    'rejects invalid fields %p',
    (fields) => {
      expect(() => driver.normalizeConfig('', { url, ...fields })).toThrow();
    },
  );
  it('keeps bodyType and formFields for a form POST', () => {
    const formFields = [
      { key: 'name', value: '{{name}}', enabled: true },
      { key: 'off', value: 'x', enabled: false },
    ];
    expect(
      driver.normalizeConfig('', {
        url,
        method: 'POST',
        bodyType: 'urlencoded',
        body: 'ignored when not raw',
        formFields,
      }),
    ).toMatchObject({ bodyType: 'urlencoded', formFields });
    expect(
      driver.normalizeConfig('', { url, method: 'POST', bodyType: 'form-data' })
        .bodyType,
    ).toBe('form-data');
  });
  it('refuses an unknown bodyType', () => {
    expect(() =>
      driver.normalizeConfig('', { url, method: 'POST', bodyType: 'none' }),
    ).toThrow('Invalid bodyType');
    expect(() =>
      driver.normalizeConfig('', { url, method: 'POST', bodyType: 1 }),
    ).toThrow('Invalid bodyType');
  });
  it.each([
    'not-an-array',
    [{ key: 'a', value: 'b' }],
    [{ key: 1, value: 'b', enabled: true }],
    [{ key: 'a', value: 'b', enabled: 'yes' }],
    [null],
    Array.from({ length: 101 }, () => ({
      key: 'a',
      value: 'b',
      enabled: true,
    })),
  ])('rejects invalid formFields %p', (formFields) => {
    expect(() =>
      driver.normalizeConfig('', { url, method: 'POST', formFields }),
    ).toThrow('Invalid formFields');
  });
  it('drops body and formFields for a GET', () => {
    expect(
      driver.normalizeConfig('', {
        url,
        bodyType: 'form-data',
        formFields: [{ key: 'a', value: 'b', enabled: true }],
      }),
    ).toMatchObject({ method: 'GET', body: null, formFields: [] });
  });
});
