import { parentPort, workerData } from 'node:worker_threads';
import { convertCadToGlb, type CadFormat, type CadQuality } from './model-conversion';

/** Runs one CAD conversion off the main thread so tag polling and requests keep running. */
interface ConversionJob {
  content: Uint8Array;
  format: CadFormat;
  quality: CadQuality;
  name: string;
}

const job = workerData as ConversionJob;
convertCadToGlb(job.content, job.format, job.quality, job.name).then(
  // Copied, not transferred: small Buffers share Node's allocation pool.
  (glb) => parentPort?.postMessage({ ok: true, glb }),
  (error: unknown) => parentPort?.postMessage({ ok: false, message: error instanceof Error ? error.message : String(error) }),
);
