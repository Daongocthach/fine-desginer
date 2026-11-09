import { HttpApiDriver } from '../drivers/http-api.driver';

describe('HTTP_API normalizeConfig', () => {
  const driver = new HttpApiDriver();
  const url = 'http://factory.local/api?area=x9';
  it('normalizes defaults, GET body and clamps polling', () => {
    expect(driver.normalizeConfig('', { url, body: 'ignored' })).toEqual({
      url,
      method: 'GET',
      headers: {},
      body: null,
      rowsPath: '',
      keyColumn: null,
      pollIntervalMs: 5000,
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
  it.each([{ method: 'PUT' }, { body: 5 }, { rowsPath: 1 }, { keyColumn: '' }])(
    'rejects invalid fields %p',
    (fields) => {
      expect(() => driver.normalizeConfig('', { url, ...fields })).toThrow();
    },
  );
});
