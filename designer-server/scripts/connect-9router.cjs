// Local development connection. Never prints credentials or changes .env.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

async function main() {
  const root = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
  const client = require(path.join(root, '9router/src/cli/api/client.js'));
  const target = path.resolve(__dirname, '../.local/9router-api-key');
  if (fs.existsSync(target)) {
    console.log('Local 9Router credential already configured.');
    return;
  }
  const existing = await client.getApiKeys();
  const reusable = existing.success && existing.data?.keys?.find(item => item.name === 'FINE Designer local' && item.key && item.isActive !== false);
  const result = reusable ? { success: true, data: reusable } : await client.createApiKey('FINE Designer local');
  if (!result.success || typeof result.data?.key !== 'string') throw new Error('Unable to configure local 9Router key. Open its dashboard and check access.');
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  fs.writeFileSync(target, result.data.key, { mode: 0o600, flag: 'wx' });
  console.log('Connected FINE Designer to local 9Router. Credential saved privately; no .env changes.');
}
main().catch(() => { console.error('9Router connection failed. Check that the installed 9router is running locally.'); process.exitCode = 1; });
