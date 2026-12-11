import {
  compareVersions,
  parseUpdateManifest,
  resolveArtifactUrl,
} from './system-update.utils';

describe('system-update.utils', () => {
  it('compares semver strings accurately', () => {
    expect(compareVersions('1.5.0', '1.4.9')).toBeGreaterThan(0);
    expect(compareVersions('v1.5.0', '1.5.0')).toBe(0);
    expect(compareVersions('1.2.10', '1.2.2')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '2.0.0')).toBeLessThan(0);
  });

  it('resolves relative artifact urls against manifest url', () => {
    expect(
      resolveArtifactUrl(
        'FineDesign-v1.5.0-win-x64.exe',
        'http://192.168.8.67/fine-design/versions.json',
      ),
    ).toBe('http://192.168.8.67/fine-design/FineDesign-v1.5.0-win-x64.exe');
  });

  it('parses manifest and extracts platform artifacts', () => {
    const manifest = parseUpdateManifest(
      {
        latest: '1.5.0',
        releasedAt: '2026-12-10T10:00:00Z',
        notes: 'Release notes',
        downloads: {
          'win32-x64': {
            filename: 'FineDesign-v1.5.0-win-x64.exe',
            url: 'FineDesign-v1.5.0-win-x64.exe',
            sha256: 'abc123',
            size: 123456,
          },
        },
      },
      'http://192.168.8.67/fine-design/versions.json',
    );

    expect(manifest.latest).toBe('1.5.0');
    expect(manifest.downloads['win32-x64']).toEqual({
      filename: 'FineDesign-v1.5.0-win-x64.exe',
      url: 'http://192.168.8.67/fine-design/FineDesign-v1.5.0-win-x64.exe',
      sha256: 'abc123',
      size: 123456,
    });
  });
});
