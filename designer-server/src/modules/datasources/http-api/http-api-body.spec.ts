import { HttpApiClient } from './http-api.client';

describe('HTTP API request body by bodyType', () => {
  const client = new HttpApiClient();
  const url = 'https://factory.local/api/items';
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('{"ok":true}'));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  /** The init passed to the last fetch call. */
  const sentInit = () =>
    fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1] as RequestInit;

  it('sends form-data as multipart with no user Content-Type', async () => {
    const result = await client.send(
      {
        url,
        method: 'POST',
        bodyType: 'form-data',
        headers: { 'content-type': 'text/plain', 'X-Trace': 'abc' },
        formFields: [
          { key: ' name ', value: '{{name}}', enabled: true },
          { key: 'qty', value: '{{qty}}', enabled: true },
        ],
      },
      { name: 'Tên & "x"', qty: 3 },
    );
    expect(result.success).toBe(true);
    const init = sentInit();
    expect(init.body).toBeInstanceOf(FormData);
    expect([...(init.body as FormData).entries()]).toEqual([
      ['name', 'Tên & "x"'],
      ['qty', '3'],
    ]);
    expect(init.headers).toEqual({ 'X-Trace': 'abc' });
  });

  it('sends urlencoded as a params string with a default Content-Type', async () => {
    await client.send(
      {
        url,
        method: 'PUT',
        bodyType: 'urlencoded',
        formFields: [
          { key: 'name', value: 'a b&c', enabled: true },
          { key: 'qty', value: '{{qty}}', enabled: true },
        ],
      },
      { qty: 2 },
    );
    const init = sentInit();
    expect(init.body).toBe('name=a+b%26c&qty=2');
    expect(init.headers).toEqual({
      'Content-Type': 'application/x-www-form-urlencoded',
    });
  });

  it('keeps a user Content-Type for urlencoded', async () => {
    await client.send({
      url,
      method: 'POST',
      bodyType: 'urlencoded',
      headers: { 'Content-Type': 'application/x-custom' },
      formFields: [{ key: 'a', value: '1', enabled: true }],
    });
    expect(sentInit().headers).toEqual({
      'Content-Type': 'application/x-custom',
    });
  });

  it('skips disabled rows and rows with an empty key', async () => {
    await client.send({
      url,
      method: 'POST',
      bodyType: 'urlencoded',
      formFields: [
        { key: 'on', value: '1', enabled: true },
        { key: 'off', value: '2', enabled: false },
        { key: '   ', value: '3', enabled: true },
        { key: '', value: '4', enabled: true },
      ],
    });
    expect(sentInit().body).toBe('on=1');
    await client.send({
      url,
      method: 'POST',
      bodyType: 'form-data',
      formFields: [
        { key: 'off', value: '2', enabled: false },
        { key: ' ', value: '3', enabled: true },
      ],
    });
    expect([...(sentInit().body as FormData).entries()]).toEqual([]);
  });

  it('never sends a body for GET, even with form fields', async () => {
    await client.send({
      url,
      bodyType: 'form-data',
      formFields: [{ key: 'a', value: '1', enabled: true }],
    });
    expect(sentInit().body).toBeNull();
    expect(sentInit().method).toBe('GET');
  });

  it('keeps raw bodies as before: JSON gets a JSON Content-Type', async () => {
    await client.send({
      url,
      method: 'POST',
      body: '{"a":1}',
      formFields: [{ key: 'ignored', value: '1', enabled: true }],
    });
    expect(sentInit().body).toBe('{"a":1}');
    expect(sentInit().headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it('keeps raw text bodies without adding a Content-Type', async () => {
    await client.send({
      url,
      method: 'POST',
      bodyType: 'raw',
      body: 'plain text',
    });
    expect(sentInit().body).toBe('plain text');
    expect(sentInit().headers).toEqual({});
  });

  it('sends the form body for a tag read (execute) too', async () => {
    await client.execute({
      url,
      method: 'POST',
      bodyType: 'urlencoded',
      formFields: [{ key: 'q', value: 'x', enabled: true }],
      rowsPath: '',
    });
    expect(sentInit().body).toBe('q=x');
  });
});
