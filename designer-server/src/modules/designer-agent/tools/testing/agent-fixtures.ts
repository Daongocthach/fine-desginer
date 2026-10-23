import type { PrismaService } from '../../../../database/prisma.service';
import type { SaveScreenDesignDto } from '../../../screens/dto/save-screen-design.dto';
import { AgentDraft } from '../agent-draft';
import { createToolContext } from '../agent-tools';

/** Test helpers: an in-memory project for the agent tools (used by specs only). */

const resolves =
  <T>(value: T) =>
  () =>
    Promise.resolve(value);

export const PROJECT_ID = '00000000-0000-4000-8000-0000000000aa';
export const SCREEN_ID = '00000000-0000-4000-8000-0000000000bb';
export const DATASOURCE_ID = '00000000-0000-4000-8000-0000000000cc';
export const OTHER_SCREEN_ID = '00000000-0000-4000-8000-0000000000ee';
export const DB_CONNECTION_ID = '00000000-0000-4000-8000-0000000000dd';

export const CATALOG = [
  ['TEXT', 180, 40, ['text', 'visible', 'color']],
  ['NUMERIC_VALUE', 160, 64, ['value', 'visible', 'color']],
  ['PANEL', 320, 220, ['visible']],
  ['ICON', 120, 120, ['color', 'visible']],
  ['REALTIME_TREND', 480, 260, []],
  ['BUTTON', 140, 44, ['text', 'disabled', 'visible']],
  ['NAVIGATION_BUTTON', 160, 48, undefined],
  ['PIE_CHART', 360, 260, undefined],
  ['SCATTER_CHART', 460, 260, undefined],
  ['DATA_TABLE', 640, 320, undefined],
].map(([type, width, height, bindable]) => ({
  type: type as string,
  name: String(type),
  category: 'BASIC',
  description: null,
  defaultWidth: width as number,
  defaultHeight: height as number,
  defaultConfig: {},
  propertySchema:
    type === 'NAVIGATION_BUTTON'
      ? { actions: ['navigate_screen'] }
      : bindable
        ? { bindable }
        : {},
}));

export function tag(
  id: string,
  name: string,
  dataType = 'Boolean',
  unit: string | null = null,
) {
  return {
    id,
    name,
    address: `ns=2;s=${name}`,
    dataType,
    access: 'READ',
    unit,
    config: {},
    datasourceId: DATASOURCE_ID,
  };
}

export function fakePrisma(
  tags: ReturnType<typeof tag>[],
  usage: { tagId: string; screenName?: string }[] = [],
  otherWidgets: unknown[] = [],
) {
  return {
    widget: { findMany: resolves(otherWidgets) },
    widgetDefinition: { findMany: resolves(CATALOG) },
    tag: { findMany: resolves(tags) },
    widgetBinding: {
      findMany: resolves(
        usage.map((item) => ({
          tagId: item.tagId,
          property: 'value',
          widget: {
            id: 'w',
            name: 'Other widget',
            screen: { id: 's', name: item.screenName ?? 'Other' },
          },
        })),
      ),
    },
    widgetAction: { findMany: resolves([]) },
    datasource: {
      findMany: resolves([
        {
          id: DATASOURCE_ID,
          name: 'PLC',
          type: 'OPC_UA',
          status: 'ACTIVE',
          _count: { tags: tags.length },
        },
      ]),
    },
    screen: {
      findMany: resolves([
        { id: SCREEN_ID, name: 'Main', type: 'PAGE' },
        { id: OTHER_SCREEN_ID, name: 'Home', type: 'PAGE' },
      ]),
    },
    projectDatabaseConnection: {
      findMany: resolves([
        {
          id: DB_CONNECTION_ID,
          name: 'MES',
          type: 'POSTGRESQL',
          databaseName: 'mes',
        },
      ]),
    },
  };
}

export function workspace(
  widgets: SaveScreenDesignDto['widgets'],
  prisma: ReturnType<typeof fakePrisma>,
  selection: string[] = [],
) {
  const draft = new AgentDraft(
    { screen: { name: 'Main' }, widgets },
    { id: SCREEN_ID, projectId: PROJECT_ID, width: 1280, height: 720 },
  );
  const tools = createToolContext(prisma as unknown as PrismaService, draft, {
    selection,
  });
  return { draft, tools };
}
