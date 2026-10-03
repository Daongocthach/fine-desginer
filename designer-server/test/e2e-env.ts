/**
 * Environment of every e2e suite, applied before any module is loaded
 * (ConfigModule validates the environment when AppModule is imported).
 */
import { rmSync } from 'node:fs';
import { useReleaseFixtures } from './release-fixtures';

process.env.REDIS_URL = '';
// A developer server or simulator may already own the OPC UA port.
process.env.OPC_UA_SIMULATOR_ENABLED = 'false';
// Suites drive release builds themselves (ReleaseBuildWorker.claim/run).
process.env.RELEASE_WORKER_ENABLED = 'false';
process.env.RELEASE_BUILD_MAX_ATTEMPTS = '2';
const fixtures = useReleaseFixtures();
process.env.FINE_E2E_RELEASE_ROOT = fixtures.root;
process.env.FINE_E2E_RUNTIME_TEMPLATE = fixtures.template;
process.on('exit', () => rmSync(fixtures.root, { recursive: true, force: true }));
