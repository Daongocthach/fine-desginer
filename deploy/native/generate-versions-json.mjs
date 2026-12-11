#!/usr/bin/env node
/**
 * Generates versions.json for http://192.168.8.67/fine-design/versions.json
 * from built artifacts in deploy/native/out/.
 *
 * Usage:
 *   node deploy/native/generate-versions-json.mjs \
 *     --version 1.5.0 \
 *     --base-url http://192.168.8.67/fine-design \
 *     --notes "Cập nhật tính năng mới" \
 *     --dir deploy/native/out
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    version: '',
    baseUrl: 'http://192.168.8.67/fine-design',
    notes: '',
    dir: 'deploy/native/out',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === '--version' && value) args.version = value;
    if (key === '--base-url' && value) args.baseUrl = value.replace(/\/$/, '');
    if (key === '--notes' && value) args.notes = value;
    if (key === '--dir' && value) args.dir = value;
  }
  return args;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function detectPlatform(filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.exe')) {
    return lower.includes('arm64') ? 'win32-arm64' : 'win32-x64';
  }
  if (lower.endsWith('.run') || lower.endsWith('.deb')) {
    return lower.includes('arm64') ? 'linux-arm64' : 'linux-x64';
  }
  return null;
}

const args = parseArgs(process.argv.slice(2));
const outDir = path.resolve(args.dir);
if (!fs.existsSync(outDir)) {
  console.error(`Directory not found: ${outDir}`);
  process.exit(1);
}

const files = fs
  .readdirSync(outDir)
  .filter((name) => name.endsWith('.exe') || name.endsWith('.run'))
  .sort();

const downloads = {};
for (const filename of files) {
  const platformKey = detectPlatform(filename);
  if (!platformKey) continue;
  const fullPath = path.join(outDir, filename);
  const stat = fs.statSync(fullPath);
  const sha256 = sha256File(fullPath);
  fs.writeFileSync(`${fullPath}.sha256`, `${sha256}  ${filename}\n`, 'utf8');
  downloads[platformKey] = {
    filename,
    url: `${args.baseUrl}/${filename}`,
    sha256,
    size: stat.size,
  };
}

let version = args.version;
if (!version && files.length > 0) {
  const match = files[0].match(/v(\d+\.\d+\.\d+)/i);
  if (match) version = match[1];
}
if (!version) {
  console.error('Missing --version (e.g. --version 1.5.0)');
  process.exit(1);
}

const manifest = {
  latest: version,
  releasedAt: new Date().toISOString(),
  notes: args.notes || `FineDesign v${version}`,
  downloads,
};

const manifestPath = path.join(outDir, 'versions.json');
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`Wrote ${manifestPath}`);
console.log(JSON.stringify(manifest, null, 2));
