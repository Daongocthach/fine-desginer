import { parentPort, workerData } from 'node:worker_threads';
import {
  convertCadToGlb,
  type CadFormat,
  type CadQuality,
} from './model-conversion';
import {
  convertMeshToGlb,
  type ConvertibleMeshFormat,
} from './model-mesh-conversion';

/** Runs one CAD or mesh conversion off the main thread so tag polling and requests keep running. */
export type ConversionJob =
  | {
      kind: 'cad';
      content: Uint8Array;
      format: CadFormat;
      quality: CadQuality;
      name: string;
    }
  | {
      kind: 'mesh';
      content: Uint8Array;
      format: ConvertibleMeshFormat;
      name: string;
    };

/** Converts one job in the current thread (the worker, or tests without a compiled worker). */
export function runConversionJob(job: ConversionJob): Promise<Uint8Array> {
  if (job.kind === 'mesh')
    return Promise.resolve().then(() =>
      convertMeshToGlb(job.format, job.content, job.name),
    );
  return convertCadToGlb(job.content, job.format, job.quality, job.name);
}

if (parentPort && workerData) {
  runConversionJob(workerData as ConversionJob).then(
    // Copied, not transferred: small Buffers share Node's allocation pool.
    (glb) => parentPort?.postMessage({ ok: true, glb }),
    (error: unknown) =>
      parentPort?.postMessage({
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      }),
  );
}
