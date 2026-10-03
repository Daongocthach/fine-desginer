import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Isolated folders for release builds in e2e tests: a minimal Runtime template
 * (same contract as designer-web/dist-runtime) and temporary storage/uploads.
 * Must run before AppModule is imported (it reads the environment).
 */
export function useReleaseFixtures() {
  const root = mkdtempSync(join(tmpdir(), 'fine-release-e2e-'));
  const template = join(root, 'template');
  mkdirSync(join(template, 'assets'), { recursive: true });
  writeFileSync(
    join(template, 'index.html'),
    '<!doctype html><html><head><meta name="fine-runtime-base" content="" /><meta name="fine-runtime-project" content="" />' +
      '<meta name="fine-runtime-release" content="" /><script type="module" src="./assets/runtime-e2e.js"></script></head><body><div id="root"></div></body></html>',
  );
  writeFileSync(join(template, 'assets', 'runtime-e2e.js'), 'export {}');
  writeFileSync(join(template, 'runtime-build.json'), JSON.stringify({ name: 'fine-runtime', version: '0.0.0-e2e', buildId: 'e2e' }));
  process.env.RUNTIME_TEMPLATE_DIR = template;
  process.env.RELEASE_STORAGE_DIR = join(root, 'releases');
  process.env.RELEASE_WORK_DIR = join(root, 'work');
  process.env.UPLOAD_DIR = join(root, 'uploads');
  return { root, template };
}
