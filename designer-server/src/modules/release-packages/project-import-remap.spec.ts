import type { DocNode, ScreenDocument } from '../../hmi-core';
import type { ProjectPackage } from './package.types';
import { remapProjectPackage } from './project-import-remap';

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S1 = id(1);
const POPUP = id(2);
const N1 = id(10);
const N2 = id(11);
const COMP = id(20);
const TAG = id(30);
const TAG_UNMAPPED = id(31);
const DS = id(40);
const DS2 = id(41);
const CODE = id(50);
const ASSET = id(60);
const ROLE = id(70);

function node(nodeId: string, extra: Partial<DocNode> = {}): DocNode {
  return {
    id: nodeId,
    name: nodeId,
    type: 'component',
    component: { id: COMP, version: 2 },
    placement: { kind: 'free', x: 0, y: 0 },
    size: {
      width: { mode: 'fixed', value: 10 },
      height: { mode: 'fixed', value: 10 },
    },
    ...extra,
  };
}

function pkg(): ProjectPackage {
  const document: ScreenDocument = {
    schemaVersion: 1,
    revision: 3,
    screen: { width: 100, height: 100 },
    rootId: 'root',
    nodes: {
      root: {
        id: 'root',
        name: 'root',
        type: 'container',
        children: [N1, N2],
        placement: { kind: 'free', x: 0, y: 0 },
        size: { width: { mode: 'fill' }, height: { mode: 'fill' } },
      },
      [N1]: node(N1, {
        props: {
          src: `asset:${ASSET}`,
          background: 'url(/uploads/screens/old/bg.png)',
          access: { allowedRoleIds: [ROLE] },
          htmlAssetId: CODE,
        },
        bindings: {
          value: { tagId: TAG, mode: 'read' },
          other: { tagId: TAG_UNMAPPED, mode: 'read' },
        },
        actions: [
          { id: 'a1', event: 'click', type: 'navigate', target: POPUP },
          {
            id: 'a2',
            event: 'click',
            type: 'writeTag',
            target: TAG,
            config: { mode: 'set', value: 1 },
          },
        ],
      }),
      [N2]: node(N2, {
        props: {
          htmlSource: `<script>fetch('/api/tags/${TAG}')</script><img src="/uploads/screens/old/bg.png">`,
        },
      }),
    },
  };
  return {
    project: {
      name: 'P',
      code: 'P',
      description: null,
      screenWidth: 100,
      screenHeight: 100,
      defaultScreenId: S1,
    },
    screens: [
      {
        id: S1,
        name: 'Main',
        description: null,
        type: 'PAGE',
        width: 100,
        height: 100,
        isStartup: true,
        background: null,
        config: { image: '/uploads/screens/old/bg.png' },
      },
      {
        id: POPUP,
        name: 'Popup',
        description: null,
        type: 'POPUP',
        width: 50,
        height: 50,
        isStartup: false,
        background: null,
        config: {},
      },
    ],
    documents: {
      [S1]: document,
      [POPUP]: {
        ...document,
        nodes: { root: { ...document.nodes.root, children: [] } },
      },
    },
    components: [
      {
        id: COMP,
        key: 'fan',
        kind: 'template',
        name: 'Fan',
        category: 'custom',
        description: null,
        versions: [
          {
            version: 2,
            source: {
              kind: 'template',
              manifest: { assets: [`asset:${ASSET}`] },
            },
          },
        ],
      },
    ],
    codeAssets: [
      {
        id: CODE,
        kind: 'HTML',
        name: 'Panel',
        source: `<div data-id="${N1}"></div>`,
      },
    ],
    languages: [{ locale: 'vi', displayName: 'Tiếng Việt', isDefault: true }],
    translations: [
      {
        widgetId: N1,
        property: 'label',
        locale: 'vi',
        value: 'A',
        status: 'SOURCE',
        sourceValue: 'A',
      },
      {
        widgetId: id(99),
        property: 'label',
        locale: 'vi',
        value: 'B',
        status: 'SOURCE',
        sourceValue: 'B',
      },
    ],
    tags: [
      {
        id: TAG,
        datasourceId: DS,
        externalId: 'ns=1;s=A',
        name: 'A',
        address: 'ns=1;s=A',
        dataType: 'Boolean',
        access: 'READ_WRITE',
        unit: null,
        config: {},
      },
      {
        id: TAG_UNMAPPED,
        datasourceId: DS2,
        externalId: 'ns=1;s=B',
        name: 'B',
        address: 'ns=1;s=B',
        dataType: 'Double',
        access: 'READ',
        unit: null,
        config: {},
      },
    ],
    datasources: [
      { id: DS, name: 'PLC', type: 'OPC_UA', externalId: 'plc' },
      { id: DS2, name: 'Meter', type: 'OPC_UA', externalId: 'meter' },
    ],
    assets: [
      {
        id: ASSET,
        name: 'a.webp',
        kind: 'IMAGE',
        mimeType: 'image/webp',
        size: 3,
        width: 1,
        height: 1,
        url: `/uploads/projects/old/assets/${ASSET}.webp`,
        file: 'project/assets/a.webp',
      },
    ],
    media: [
      { url: '/uploads/screens/old/bg.png', file: 'project/media/0001.png' },
    ],
  };
}

describe('remapProjectPackage', () => {
  let counter = 0;
  const newId = () => id(1000 + ++counter);
  const NEW_ASSET = id(5000);
  const remap = () =>
    remapProjectPackage(pkg(), {
      datasources: new Map([
        [DS, id(900)],
        [DS2, null],
      ]),
      urls: new Map([
        [
          `/uploads/projects/old/assets/${ASSET}.webp`,
          `/uploads/projects/new/assets/${NEW_ASSET}.webp`,
        ],
        [
          '/uploads/screens/old/bg.png',
          '/uploads/projects/new/imported/bg.webp',
        ],
      ]),
      presetIds: new Map([[ASSET, NEW_ASSET]]),
      newId,
    });

  it('gives every entity a new id and rewrites the structured references', () => {
    const result = remap();
    const all = JSON.stringify({
      documents: result.documents,
      screens: result.screens,
      components: result.components,
    });
    // No structured reference to a source id is left (custom code is checked separately).
    for (const old of [S1, POPUP, N1, COMP, TAG, ASSET, ROLE, CODE]) {
      const withoutCode = all.replace(/<script>.*?<\/script>/g, '');
      expect(withoutCode).not.toContain(old);
    }
    const screen = result.ids.get(S1)!;
    const document = result.documents[screen];
    const n1 = result.ids.get(N1)!;
    expect(result.defaultScreenId).toBe(screen);
    expect(document.rootId).toBe('root');
    expect(document.nodes.root.children).toEqual([n1, result.ids.get(N2)]);
    expect(document.nodes[n1].id).toBe(n1);
    expect(document.nodes[n1].component).toEqual({
      id: result.ids.get(COMP),
      version: 2,
    });
    expect(document.nodes[n1].bindings?.value.tagId).toBe(result.ids.get(TAG));
    expect(document.nodes[n1].actions?.[0].target).toBe(result.ids.get(POPUP));
    expect(document.nodes[n1].actions?.[1].target).toBe(result.ids.get(TAG));
    expect(document.nodes[n1].props).toMatchObject({
      src: `asset:${NEW_ASSET}`,
      background: 'url(/uploads/projects/new/imported/bg.webp)',
      access: {},
      htmlAssetId: result.ids.get(CODE),
    });
    expect(result.screens[0].config).toEqual({
      image: '/uploads/projects/new/imported/bg.webp',
    });
    expect(result.components[0].versions[0].source).toEqual({
      kind: 'template',
      manifest: { assets: [`asset:${NEW_ASSET}`] },
    });
    expect(result.assets[0]).toMatchObject({
      id: NEW_ASSET,
      url: `/uploads/projects/new/assets/${NEW_ASSET}.webp`,
    });
    expect(result).not.toHaveProperty('defaultRoleId');
    expect(result).not.toHaveProperty('loginScreenId');
    expect(result.translations).toEqual([
      expect.objectContaining({ widgetId: n1, value: 'A' }),
    ]);
  });

  it('creates only the tags of mapped connections; unmapped tags still get fresh ids', () => {
    const result = remap();
    expect(result.tags).toHaveLength(1);
    expect(result.tags[0]).toMatchObject({
      id: result.ids.get(TAG),
      datasourceId: id(900),
    });
    const n1 = result.documents[result.ids.get(S1)!].nodes[result.ids.get(N1)!];
    expect(n1.bindings?.other.tagId).toBe(result.ids.get(TAG_UNMAPPED));
    expect(result.warnings).toContainEqual(
      expect.objectContaining({
        code: 'DATASOURCE_UNMAPPED',
        params: { name: 'Meter', count: 1 },
      }),
    );
  });

  it('never rewrites custom code and reports source ids and URLs found in it', () => {
    const result = remap();
    const n2 = result.documents[result.ids.get(S1)!].nodes[result.ids.get(N2)!];
    expect(n2.props?.htmlSource).toBe(
      `<script>fetch('/api/tags/${TAG}')</script><img src="/uploads/screens/old/bg.png">`,
    );
    expect(result.codeAssets[0].source).toBe(`<div data-id="${N1}"></div>`);
    const codes = result.warnings.map((warning) => warning.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'CUSTOM_CODE_ID',
        'CUSTOM_CODE_URL',
        'TRANSLATIONS_SKIPPED',
      ]),
    );
  });

  it('gives widget action and binding rows new ids, keeping action order keyed by them', () => {
    const source = pkg();
    const ACTION = id(700);
    const LEGACY = id(701);
    const BINDING = id(702);
    const LEGACY_BINDING = id(703);
    const target = source.documents[S1].nodes[N1];
    target.actions = [{ id: ACTION, event: 'click', type: 'navigate', target: POPUP }];
    target.meta = {
      actionOrder: { [ACTION]: 1 },
      legacyActions: [{ id: LEGACY, event: 'LOAD', action: 'RUN_SCRIPT', config: {} }],
      bindingIds: { value: BINDING },
      legacyBindings: [{ id: LEGACY_BINDING, tagId: TAG, property: 'x' }],
    };
    const result = remapProjectPackage(source, {
      datasources: new Map(),
      urls: new Map(),
      newId,
    });
    const node = result.documents[result.ids.get(S1)!].nodes[result.ids.get(N1)!];
    const json = JSON.stringify(result.documents);
    expect(json).not.toContain(ACTION);
    expect(json).not.toContain(LEGACY);
    expect(json).not.toContain(BINDING);
    expect(json).not.toContain(LEGACY_BINDING);
    const newAction = node.actions![0].id;
    expect(node.meta?.actionOrder).toEqual({ [newAction]: 1 });
  });

  it('refuses ambiguous ids', () => {
    const broken = pkg();
    broken.components[0].id = S1;
    expect(() =>
      remapProjectPackage(broken, { datasources: new Map(), urls: new Map() }),
    ).toThrow(/used by a screen and a component/);
  });

  it('points TAG_TABLE connection filters at the new connection, or all connections when unmapped', () => {
    const input = pkg();
    const doc = input.documents[S1];
    doc.nodes[N1] = {
      ...doc.nodes[N1],
      props: { ...doc.nodes[N1].props, tagDatasourceId: DS.toUpperCase() },
    };
    doc.nodes[N2] = {
      ...doc.nodes[N2],
      props: { ...doc.nodes[N2].props, tagDatasourceId: DS2 },
    };
    input.screens[0].config = { tagDatasourceId: id(777) };
    const result = remapProjectPackage(input, {
      datasources: new Map([
        [DS, id(900)],
        [DS2, null],
      ]),
      urls: new Map(),
      newId,
    });
    const nodes = result.documents[result.ids.get(S1)!].nodes;
    expect(nodes[result.ids.get(N1)!].props?.tagDatasourceId).toBe(id(900));
    expect(nodes[result.ids.get(N2)!].props?.tagDatasourceId).toBe('');
    expect(result.screens[0].config).toEqual({ tagDatasourceId: '' });
  });
  it('clears DATA_TABLE connections and keeps their SQL as written', () => {
    const input = pkg();
    const doc = input.documents[S1];
    const sql = `SELECT * FROM files WHERE path LIKE '/uploads/%' AND id = '${N1}'`;
    doc.nodes[N1] = {
      ...doc.nodes[N1],
      props: { ...doc.nodes[N1].props, dataConnectionId: DS, dataQuery: sql },
    };
    const result = remapProjectPackage(input, {
      datasources: new Map(),
      urls: new Map(),
      newId,
    });
    const node =
      result.documents[result.ids.get(S1)!].nodes[result.ids.get(N1)!];
    expect(node.props?.dataConnectionId).toBe('');
    expect(node.props?.dataQuery).toBe(sql);
  });

  it('remaps event handlers: screen, script and tags', () => {
    const base = pkg();
    const handlerId = id(700);
    const projectHandlerId = id(701);
    const result = remapProjectPackage(
      {
        ...base,
        eventHandlers: [
          {
            id: handlerId,
            screenId: S1,
            event: 'TIMER',
            action: 'RUN_SCRIPT',
            target: null,
            config: {
              intervalMs: 1000,
              assetId: CODE,
              function: 'tick',
              writeTagIds: [TAG],
            },
            sortOrder: 0,
          },
          {
            id: projectHandlerId,
            screenId: null,
            event: 'TAG_CHANGE',
            action: 'NAVIGATE_SCREEN',
            target: S1,
            config: { tagIds: [TAG] },
            sortOrder: 0,
          },
        ],
      },
      { datasources: new Map([[DS, id(900)]]), urls: new Map(), newId },
    );
    const [screenHandler, projectHandler] = result.eventHandlers;
    expect(screenHandler).toMatchObject({
      id: result.ids.get(handlerId),
      screenId: result.ids.get(S1),
      config: {
        intervalMs: 1000,
        assetId: result.ids.get(CODE),
        function: 'tick',
        writeTagIds: [result.ids.get(TAG)],
      },
    });
    expect(projectHandler).toMatchObject({
      screenId: null,
      target: result.ids.get(S1),
      config: { tagIds: [result.ids.get(TAG)] },
    });
  });
});
