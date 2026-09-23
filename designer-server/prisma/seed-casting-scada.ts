import { Prisma, PrismaClient, ProjectStatus } from '@prisma/client';

const prisma = new PrismaClient();

const PROJECT_ID = '11000000-0000-4000-8000-000000000001';
const SCREEN_IDS = {
  overview: '51000000-0000-4000-8000-000000000001',
  gas: '51000000-0000-4000-8000-000000000002',
  electric200: '51000000-0000-4000-8000-000000000003',
  electric150b: '51000000-0000-4000-8000-000000000004',
  history: '51000000-0000-4000-8000-000000000005',
  alarms: '51000000-0000-4000-8000-000000000006',
} as const;

type WidgetSeed = {
  id: string;
  screenId: string;
  type: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  config: Prisma.InputJsonValue;
};

const screenEntries = [
  {
    key: 'overview',
    name: 'Overview',
    description: 'Casting workshop overview',
    isStartup: true,
  },
  {
    key: 'gas',
    name: 'Gas Furnace 150A',
    description: 'Gas furnace monitoring screen',
    isStartup: false,
  },
  {
    key: 'electric200',
    name: 'Electric Furnace 200',
    description: 'Electric furnace 200 monitoring screen',
    isStartup: false,
  },
  {
    key: 'electric150b',
    name: 'Electric Furnace 150B',
    description: 'Electric furnace 150B monitoring screen',
    isStartup: false,
  },
  {
    key: 'history',
    name: 'Historical Data',
    description: 'Historical production data',
    isStartup: false,
  },
  {
    key: 'alarms',
    name: 'Alarms',
    description: 'Workshop alarm list',
    isStartup: false,
  },
] as const;

const tabs = [
  { key: 'overview', label: '◉  Overview', width: 290 },
  { key: 'gas', label: '♨  Gas Furnace 150A', width: 310 },
  { key: 'electric200', label: 'ϟ  Electric Furnace 200', width: 310 },
  { key: 'electric150b', label: 'ϟ  Electric Furnace 150B', width: 320 },
  { key: 'history', label: '▥  Historical Data', width: 285 },
  { key: 'alarms', label: '●  Alarms', width: 245 },
] as const;

let widgetSequence = 1;
function widgetId() {
  const suffix = String(widgetSequence++).padStart(12, '0');
  return `61000000-0000-4000-8000-${suffix}`;
}

function widget(
  screenId: string,
  type: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  config: Prisma.InputJsonValue,
): WidgetSeed {
  return {
    id: widgetId(),
    screenId,
    type,
    name,
    x,
    y,
    width,
    height,
    zIndex,
    config,
  };
}

function commonWidgets(screenId: string, activeKey: keyof typeof SCREEN_IDS) {
  const widgets: WidgetSeed[] = [
    widget(screenId, 'TEXT', 'Project title', 115, 38, 700, 54, 2, {
      text: 'Client 1 - Casting SCADA',
      fontSize: 36,
      color: '#f8fafc',
      align: 'left',
    }),
    widget(screenId, 'TEXT', 'Project subtitle', 115, 92, 750, 32, 2, {
      text: 'Monitor and control the casting furnace system - Workshop X1',
      fontSize: 20,
      color: '#8ca2bf',
      align: 'left',
    }),
    widget(screenId, 'ICON', 'Monitor icon', 28, 38, 65, 65, 2, {
      icon: 'monitor',
      size: 52,
      color: '#c9d7ea',
    }),
    widget(screenId, 'INDICATOR', 'Connection status', 1235, 48, 245, 50, 2, {
      label: 'Running',
      state: 'running',
      colorOn: '#13e889',
      textColor: '#13e889',
    }),
    widget(screenId, 'TEXT', 'Connection address', 1305, 95, 260, 28, 2, {
      text: 'Connected 192.168.1.101',
      fontSize: 16,
      color: '#8ca2bf',
      align: 'left',
    }),
    widget(screenId, 'DATETIME', 'Current time', 1610, 54, 270, 48, 2, {
      textColor: '#c9d7ea',
      iconColor: '#8ca2bf',
    }),
    widget(screenId, 'PANEL', 'Navigation background', 24, 150, 1872, 74, 0, {
      background: '#0d1823',
      borderColor: '#294052',
      borderWidth: 1,
      radius: 10,
      shadow: false,
    }),
  ];

  let x = 24;
  for (const tab of tabs) {
    const active = tab.key === activeKey;
    widgets.push(
      widget(
        screenId,
        'NAVIGATION_BUTTON',
        `${tab.label} navigation`,
        x,
        150,
        tab.width,
        74,
        3,
        {
          text: tab.label,
          targetScreenId: SCREEN_IDS[tab.key],
          showIcon: false,
          textColor: active ? '#4da3ff' : '#d2dceb',
          background: active ? '#10243a' : 'transparent',
          borderColor: active ? '#278dff' : 'transparent',
        },
      ),
    );
    x += tab.width;
  }
  return widgets;
}

const furnaces = [
  {
    name: 'GAS FURNACE 150A',
    temperature: '1080°C',
    code: '2009962',
    positions: ['D23', 'E01'],
  },
  {
    name: 'ELECTRIC FURNACE 200',
    temperature: '1192°C',
    code: '1609174',
    positions: ['F11', 'G05'],
  },
  {
    name: 'ELECTRIC FURNACE 150B',
    temperature: '3276°C',
    code: '1601109',
    positions: ['H06', 'I02'],
  },
] as const;

function overviewWidgets() {
  const screenId = SCREEN_IDS.overview;
  const widgets = commonWidgets(screenId, 'overview');
  furnaces.forEach((furnace, index) => {
    const x = 24 + index * 624;
    widgets.push(
      widget(screenId, 'PANEL', `${furnace.name} panel`, x, 248, 600, 760, 0, {
        background: '#101c27',
        borderColor: '#243a4b',
        borderWidth: 1,
        radius: 10,
        shadow: false,
      }),
      widget(
        screenId,
        'TEXT',
        `${furnace.name} title`,
        x + 35,
        280,
        370,
        42,
        2,
        {
          text: furnace.name,
          fontSize: 25,
          color: '#f8fafc',
          align: 'left',
        },
      ),
      widget(
        screenId,
        'INDICATOR',
        `${furnace.name} status`,
        x + 390,
        275,
        170,
        52,
        2,
        {
          label: 'Running',
          state: 'running',
          colorOn: '#13e889',
          textColor: '#13e889',
          background: '#0b4838',
        },
      ),
      widget(
        screenId,
        'TEXT',
        `${furnace.name} temperature`,
        x + 70,
        355,
        460,
        125,
        2,
        {
          text: furnace.temperature,
          fontSize: 82,
          color: '#ff463d',
          align: 'center',
        },
      ),
      widget(
        screenId,
        'LINE',
        `${furnace.name} divider`,
        x + 35,
        520,
        530,
        2,
        2,
        {
          stroke: '#3a5264',
          strokeWidth: 1,
        },
      ),
      widget(
        screenId,
        'TEXT',
        `${furnace.name} product heading`,
        x + 35,
        558,
        300,
        30,
        2,
        {
          text: 'PRODUCT INFORMATION',
          fontSize: 16,
          color: '#acc4e2',
          align: 'left',
        },
      ),
    );
    [1, 2].forEach((row) => {
      const y = 606 + (row - 1) * 70;
      widgets.push(
        widget(
          screenId,
          'PANEL',
          `${furnace.name} product ${row} panel`,
          x + 35,
          y,
          530,
          62,
          1,
          {
            background: '#152432',
            borderColor: '#294052',
            borderWidth: 1,
            radius: 8,
            shadow: false,
          },
        ),
        widget(
          screenId,
          'TEXT',
          `${furnace.name} product ${row} label`,
          x + 55,
          y + 10,
          220,
          42,
          2,
          {
            text: `Product Code ${row}`,
            fontSize: 18,
            color: '#d3deed',
            align: 'left',
          },
        ),
        widget(
          screenId,
          'TEXT',
          `${furnace.name} product ${row} value`,
          x + 300,
          y + 10,
          210,
          42,
          2,
          {
            text: furnace.code,
            fontSize: 20,
            color: '#f8fafc',
            align: 'left',
          },
        ),
      );
    });
    widgets.push(
      widget(
        screenId,
        'TEXT',
        `${furnace.name} positions heading`,
        x + 35,
        770,
        340,
        30,
        2,
        {
          text: 'CASTING MACHINE POSITIONS',
          fontSize: 16,
          color: '#acc4e2',
          align: 'left',
        },
      ),
    );
    furnace.positions.forEach((position, positionIndex) => {
      const positionX = x + 35 + positionIndex * 275;
      widgets.push(
        widget(
          screenId,
          'PANEL',
          `${furnace.name} ${position} panel`,
          positionX,
          820,
          255,
          82,
          1,
          {
            background: '#152432',
            borderColor: '#294052',
            borderWidth: 1,
            radius: 8,
            shadow: false,
          },
        ),
        widget(
          screenId,
          'TEXT',
          `${furnace.name} ${position}`,
          positionX + 25,
          837,
          120,
          45,
          2,
          {
            text: position,
            fontSize: 21,
            color: '#f8fafc',
            align: 'left',
          },
        ),
        widget(
          screenId,
          'ELLIPSE',
          `${furnace.name} ${position} indicator`,
          positionX + 188,
          842,
          32,
          32,
          2,
          {
            fill: '#13e889',
            stroke: '#13e889',
          },
        ),
      );
    });
  });
  return widgets;
}

function placeholderWidgets(
  screenKey: Exclude<keyof typeof SCREEN_IDS, 'overview'>,
  title: string,
) {
  const screenId = SCREEN_IDS[screenKey];
  return [
    ...commonWidgets(screenId, screenKey),
    widget(screenId, 'PANEL', `${title} content`, 24, 248, 1872, 760, 0, {
      background: '#101c27',
      borderColor: '#243a4b',
      borderWidth: 1,
      radius: 10,
      shadow: false,
    }),
    widget(screenId, 'TEXT', `${title} heading`, 190, 520, 1540, 100, 2, {
      text: title,
      fontSize: 52,
      color: '#f8fafc',
      align: 'center',
    }),
  ];
}

async function main() {
  const owner = await prisma.user.findFirst({
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });
  if (!owner)
    throw new Error(
      'No user exists. Create an account or run the base seed first.',
    );

  const project = await prisma.project.upsert({
    where: { id: PROJECT_ID },
    update: {
      name: 'Casting Workshop SCADA',
      description:
        'Monitor and control the casting furnace system - Workshop X1',
      status: ProjectStatus.STOPPED,
    },
    create: {
      id: PROJECT_ID,
      name: 'Casting Workshop SCADA',
      description:
        'Monitor and control the casting furnace system - Workshop X1',
      ownerId: owner.id,
      status: ProjectStatus.STOPPED,
    },
  });

  const users = await prisma.user.findMany({ select: { id: true } });
  for (const user of users) {
    const permission = user.id === owner.id ? 'ADMIN' : 'EDIT';
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: project.id, userId: user.id } },
      update: { permission },
      create: { projectId: project.id, userId: user.id, permission },
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.screen.updateMany({
      where: { projectId: project.id },
      data: { isStartup: false },
    });
    for (const entry of screenEntries) {
      const screenId = SCREEN_IDS[entry.key];
      await tx.screen.upsert({
        where: { id: screenId },
        update: {
          projectId: project.id,
          name: entry.name,
          description: entry.description,
          type: 'PAGE',
          width: 1920,
          height: 1080,
          isStartup: entry.isStartup,
          background: '#09131d',
          config: {
            folder: 'Casting SCADA',
            status: 'ACTIVE',
            showInNavigation: true,
          },
        },
        create: {
          id: screenId,
          projectId: project.id,
          name: entry.name,
          description: entry.description,
          type: 'PAGE',
          width: 1920,
          height: 1080,
          isStartup: entry.isStartup,
          background: '#09131d',
          config: {
            folder: 'Casting SCADA',
            status: 'ACTIVE',
            showInNavigation: true,
          },
        },
      });
    }

    const screenIds = Object.values(SCREEN_IDS);
    await tx.widget.deleteMany({ where: { screenId: { in: screenIds } } });
    const widgets = [
      ...overviewWidgets(),
      ...placeholderWidgets('gas', 'Gas Furnace 150A'),
      ...placeholderWidgets('electric200', 'Electric Furnace 200'),
      ...placeholderWidgets('electric150b', 'Electric Furnace 150B'),
      ...placeholderWidgets('history', 'Historical Data'),
      ...placeholderWidgets('alarms', 'Alarms'),
    ];
    await tx.widget.createMany({ data: widgets });
  });

  console.log(
    `Created project "${project.name}" with ${screenEntries.length} navigable screens.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
