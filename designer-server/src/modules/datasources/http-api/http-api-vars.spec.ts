import { BadRequestException } from '@nestjs/common';
import {
  applyHttpApiVars,
  checkHttpApiVars,
  httpApiVarNames,
} from './http-api-vars';

const base = {
  url: 'https://factory.local/api/items/{{id}}?name={{ name }}',
  headers: { 'X-Line': '{{line}}', Accept: 'application/json' },
  body: '{"name": "{{name}}", "qty": {{qty}}}',
};

describe('httpApiVarNames', () => {
  it('lists unique names from url, headers and body in order', () => {
    expect(httpApiVarNames(base)).toEqual(['id', 'name', 'line', 'qty']);
  });
  it('handles a GET config without body', () => {
    expect(
      httpApiVarNames({ url: 'https://x/{{a}}', headers: {}, body: null }),
    ).toEqual(['a']);
  });
});

describe('applyHttpApiVars', () => {
  it('encodes URL values, stringifies header values and inserts body raw', () => {
    const result = applyHttpApiVars(base, {
      id: 'a/b c',
      name: 'Tên "x"',
      line: 2,
      qty: 3,
    });
    expect(result.url).toBe(
      'https://factory.local/api/items/a%2Fb%20c?name=T%C3%AAn%20%22x%22',
    );
    expect(result.headers).toEqual({
      'X-Line': '2',
      Accept: 'application/json',
    });
    expect(result.body).toBe('{"name": "Tên "x"", "qty": 3}');
  });
  it('turns null into the text null in every position', () => {
    const result = applyHttpApiVars(base, {
      id: null,
      name: null,
      line: null,
      qty: null,
    });
    expect(result.url).toContain('items/null?name=null');
    expect(result.headers['X-Line']).toBe('null');
    expect(result.body).toBe('{"name": "null", "qty": null}');
  });
  it('keeps the config unchanged when it has no placeholders', () => {
    const plain = { url: 'https://x/a', headers: {}, body: null };
    expect(applyHttpApiVars(plain, { unused: 1 })).toEqual(plain);
  });
  it('refuses a placeholder without a value', () => {
    expect(() => applyHttpApiVars(base, { id: 1 })).toThrow(
      new BadRequestException('missing variable "name"'),
    );
  });
  it('refuses a header value that breaks the header line', () => {
    expect(() =>
      applyHttpApiVars(base, {
        id: 1,
        name: 'a',
        line: 'x\r\nInjected: 1',
        qty: 1,
      }),
    ).toThrow('Invalid headers');
    expect(() =>
      applyHttpApiVars(base, { id: 1, name: 'a', line: 'x\0', qty: 1 }),
    ).toThrow('Invalid headers');
  });
  it('ignores extra variables', () => {
    const plain = { url: 'https://x/a', headers: {}, body: null };
    expect(() => applyHttpApiVars(plain, { extra: 'ok' })).not.toThrow();
  });
  it('refuses invalid vars before substituting', () => {
    expect(() =>
      applyHttpApiVars(base, { id: { nested: 1 } } as never),
    ).toThrow('Invalid variable value');
  });
});

describe('checkHttpApiVars', () => {
  it('accepts up to 50 keys with scalar values', () => {
    const vars = Object.fromEntries(
      Array.from({ length: 50 }, (_, i) => [`v${i}`, i]),
    );
    expect(checkHttpApiVars(vars)).toBeNull();
    expect(checkHttpApiVars({ a: 'x', b: true, c: null, d: 1.5 })).toBeNull();
  });
  it('refuses more than 50 keys', () => {
    const vars = Object.fromEntries(
      Array.from({ length: 51 }, (_, i) => [`v${i}`, i]),
    );
    expect(checkHttpApiVars(vars)).toBe('Too many variables');
  });
  it('refuses strings longer than 2000 characters', () => {
    expect(checkHttpApiVars({ a: 'x'.repeat(2000) })).toBeNull();
    expect(checkHttpApiVars({ a: 'x'.repeat(2001) })).toBe(
      'Variable value is too long',
    );
  });
  it('refuses non-object vars and non-scalar values', () => {
    expect(checkHttpApiVars([])).toBe('Invalid vars');
    expect(checkHttpApiVars('x')).toBe('Invalid vars');
    expect(checkHttpApiVars({ a: [1] })).toBe('Invalid variable value');
    expect(checkHttpApiVars({ a: undefined })).toBe('Invalid variable value');
  });
});

describe('form fields placeholders', () => {
  const form = {
    url: 'https://x/a',
    headers: {},
    body: null,
    formFields: [
      { key: '{{field}}', value: '{{name}} & {{qty}}', enabled: true },
      { key: 'plain', value: 'no vars', enabled: false },
    ],
  };
  it('lists names from form field keys and values', () => {
    expect(httpApiVarNames(form)).toEqual(['field', 'name', 'qty']);
  });
  it('replaces keys and values raw, without encoding', () => {
    const result = applyHttpApiVars(form, {
      field: 'a b',
      name: 'Tên & "x"',
      qty: 2,
    });
    expect(result.formFields).toEqual([
      { key: 'a b', value: 'Tên & "x" & 2', enabled: true },
      { key: 'plain', value: 'no vars', enabled: false },
    ]);
  });
  it('refuses a missing variable used in a form field', () => {
    expect(() => applyHttpApiVars(form, { field: 'a', name: 'b' })).toThrow(
      new BadRequestException('missing variable "qty"'),
    );
  });
  it('leaves a config without formFields without the key', () => {
    const plain = { url: 'https://x/a', headers: {}, body: null };
    expect(applyHttpApiVars(plain, {})).toEqual(plain);
  });
});

describe('disabled form rows', () => {
  it('ignores placeholders of disabled or blank-key rows', () => {
    const config = {
      url: 'http://x',
      headers: {},
      body: null,
      formFields: [
        { key: 'a', value: '{{on}}', enabled: true },
        { key: 'b', value: '{{off}}', enabled: false },
        { key: ' ', value: '{{blank}}', enabled: true },
      ],
    };
    expect(httpApiVarNames(config)).toEqual(['on']);
    expect(applyHttpApiVars(config, { on: 'v' }).formFields?.[1].value).toBe(
      '{{off}}',
    );
  });
});
