import type { Response } from 'express';
import { join } from 'node:path';
import { setUploadHeaders } from './upload-cors';

function headersFor(path: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const res = { setHeader: (name: string, value: string) => (headers[name] = value) };
  setUploadHeaders(res as unknown as Response, path);
  return headers;
}

describe('setUploadHeaders', () => {
  it('lets any origin read a project asset', () => {
    const path = join('/srv', 'uploads', 'projects', 'p1', 'assets', 'a.glb');
    expect(headersFor(path)['Access-Control-Allow-Origin']).toBe('*');
  });

  it('leaves other uploads same-origin', () => {
    expect(headersFor(join('/srv', 'uploads', 'screens', 'x.png'))).toEqual({});
    expect(headersFor(join('/srv', 'uploads', 'projects', 'p1', 'other', 'a.glb'))).toEqual({});
  });
});
