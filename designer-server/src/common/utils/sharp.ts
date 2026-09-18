import type { Sharp, SharpOptions } from 'sharp';
import { createRequire } from 'node:module';

type SharpFactory = {
  (input?: Buffer, options?: SharpOptions): Sharp;
  (options?: SharpOptions): Sharp;
};

const loadModule = createRequire(__filename);

export const sharp = loadModule('sharp') as SharpFactory;
