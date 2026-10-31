import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { CadFormat, CadQuality } from './model-conversion';

/** scripts/cad-to-glb.py, from both src/ (tests) and dist/. */
export const NATIVE_CONVERTER_SCRIPT = resolve(
  __dirname,
  '../../..',
  'scripts',
  'cad-to-glb.py',
);

/**
 * Meshing tolerances of the native converter, in the CAD file's length unit
 * (millimetres for most files): absolute, unlike the bounding-box ratio of the
 * WebAssembly converter, which large layouts turn into centimetres.
 */
const TOLERANCE: Record<CadQuality, { linear: number; angular: number }> = {
  low: { linear: 1, angular: 0.8 },
  medium: { linear: 0.5, angular: 0.5 },
  high: { linear: 0.1, angular: 0.25 },
};

/** The Python interpreter is missing or has no cascadio: the fallback is not installed. */
export class NativeConverterUnavailableError extends Error {}

/**
 * Converts a STEP or IGES file to GLB with native OpenCASCADE (Python +
 * cascadio), which has no 2 GB memory cap. Runs in a child process so a crash
 * or out-of-memory kill cannot take the server down.
 */
export async function convertCadNatively(
  python: string,
  content: Uint8Array,
  format: Exclude<CadFormat, 'brep'>,
  quality: CadQuality,
  timeoutMs: number,
  script = NATIVE_CONVERTER_SCRIPT,
): Promise<Uint8Array> {
  const directory = await mkdtemp(join(tmpdir(), 'fine-cad-'));
  try {
    const input = join(directory, `model.${format === 'step' ? 'stp' : 'igs'}`);
    const output = join(directory, 'model.glb');
    await writeFile(input, content);
    const tolerance = TOLERANCE[quality];
    await run(
      python,
      [
        script,
        format,
        input,
        output,
        String(tolerance.linear),
        String(tolerance.angular),
      ],
      timeoutMs,
    );
    return await readFile(output);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function run(command: string, args: string[], timeoutMs: number) {
  return new Promise<void>((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-2000);
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.once('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        error.code === 'ENOENT'
          ? new NativeConverterUnavailableError(`${command} not found`)
          : error,
      );
    });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      const detail = stderr.trim().split('\n').pop() ?? '';
      if (code === 0) resolvePromise();
      else if (code === 2)
        reject(
          new NativeConverterUnavailableError(
            detail || 'cascadio is not installed',
          ),
        );
      else if (signal === 'SIGKILL')
        reject(new Error('The conversion took too long or ran out of memory'));
      else
        reject(
          new Error(
            detail || `The converter exited with code ${code ?? signal}`,
          ),
        );
    });
  });
}
