import { buildProjectPackage } from './project-package';
import { parseProjectPackage } from './package-parse';
import { PROJECT_FILES } from './package.types';
import type { ReadPackage } from './package-zip';
import type { ReleasePackageData } from '../hmi/release-package-data';

const screenId = '20000000-0000-4000-8000-000000000001';
const project = { name: 'Project', code: 'PROJECT', screenWidth: 100, screenHeight: 100 };
const legacyData = {
  version: 1, capturedAt: new Date().toISOString(),
  project: { code: 'PROJECT', description: null, runtime: { authMode: 'PROJECT', defaultRoleId: 'old' } },
  screens: {}, tags: [], datasources: [], runtimeRoles: 'malformed legacy roles', assets: [],
} as unknown as ReleasePackageData;

describe('runtime-auth compatibility of exported/imported packages', () => {
  it('exports no runtime roles/settings and ignores even malformed historical role files on import', () => {
    const { data } = buildProjectPackage({ id: 'release', projectId: '10000000-0000-4000-8000-000000000001', snapshot: {
      format: 2, project: { ...project, defaultScreenId: screenId },
      screens: [{ id: screenId, name: 'Main', width: 100, height: 100, isStartup: true }],
      documents: { [screenId]: { schemaVersion: 1, revision: 1, screen: { width: 100, height: 100 }, rootId: 'root', nodes: { root: { id: 'root', type: 'container', actions: [{ type: 'SIGN_IN' }, { type: 'NOTIFY', event: 'CLICK', config: { message: 'hello' } }] } } } },
      eventHandlers: [{ action: 'LOGIN', invalidLegacyField: true }], runtimeAccess: { roles: [] },
    } }, project, legacyData);
    expect(data).not.toHaveProperty('runtimeRoles');
    expect(data.project).not.toHaveProperty('runtime');
    expect(data.eventHandlers).toEqual([]);
    expect(data.documents[screenId].nodes.root.actions).toHaveLength(1);
    const json = new Map<string, Buffer>();
    for (const [key, file] of Object.entries(PROJECT_FILES)) {
      json.set(file, Buffer.from(JSON.stringify(data[key as keyof typeof data] ?? [])));
    }
    // Legacy auth-only metadata must not be validated or restored.
    json.set(PROJECT_FILES.project, Buffer.from(JSON.stringify({ ...data.project, runtime: 'invalid legacy settings' })));
    json.set('project/runtime-roles.json', Buffer.from('not even valid JSON'));
    json.set(PROJECT_FILES.eventHandlers, Buffer.from(JSON.stringify([{ action: 'REGISTER', invalid: true }])));
    const parsed = parseProjectPackage({ manifest: { release: { format: 2 } } as ReadPackage['manifest'], json, files: new Map() });
    expect(parsed).not.toHaveProperty('runtimeRoles');
    expect(parsed.project).not.toHaveProperty('runtime');
    expect(parsed.eventHandlers).toEqual([]);
  });
});
