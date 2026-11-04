import { PrismaService } from '../../database/prisma.service';
import { ScreenDesignWidgetDto } from './dto/save-screen-design.dto';
import { ScreensService } from './screens.service';

const screenId = '50000000-0000-4000-8000-000000000001';
const firstId = '50000000-0000-4000-8000-000000000002';
const secondId = '50000000-0000-4000-8000-000000000003';
const newId = '50000000-0000-4000-8000-000000000004';
const explicitId = '50000000-0000-4000-8000-000000000005';

function setup(
  previous: Array<{ id: string; zIndex: number; rotation: number }>,
) {
  const update = jest.fn();
  const createMany = jest.fn();
  const tx = {
    screen: {
      findUnique: jest.fn().mockResolvedValue({
        projectId: 'project-1',
        width: 1920,
        height: 1080,
        project: { languages: [{ locale: 'vi', isDefault: true }] },
      }),
      update: jest.fn(),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: screenId }),
    },
    widget: {
      findMany: jest.fn().mockResolvedValue(
        previous.map((widget) => ({
          ...widget,
          type: 'TEXT',
          config: {},
          translations: [],
        })),
      ),
      update,
      createMany,
      deleteMany: jest.fn(),
    },
    widgetDefinition: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { type: 'TEXT', defaultWidth: 100, defaultHeight: 40 },
        ]),
    },
    screenDocumentRow: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
    widgetBinding: { deleteMany: jest.fn() },
    widgetAction: { deleteMany: jest.fn() },
    widgetTranslation: { deleteMany: jest.fn() },
  };
  const service = new ScreensService({
    $transaction: jest.fn().mockImplementation((callback) => callback(tx)),
  } as unknown as PrismaService);
  return { service, update, createMany };
}

const widget = (
  id?: string,
  position?: ScreenDesignWidgetDto['position'],
): ScreenDesignWidgetDto => ({ id, name: 'Text', type: 'TEXT', position });

describe('ScreensService design position defaults', () => {
  it('preserves existing layers and rotation with partial or omitted position', async () => {
    const { service, update } = setup([
      { id: firstId, zIndex: 17, rotation: 45 },
      { id: secondId, zIndex: 4, rotation: -30 },
    ]);
    await service.saveDesign(screenId, {
      widgets: [widget(firstId, { x: 20 }), widget(secondId)],
    });
    for (const [id, zIndex, rotation] of [
      [firstId, 17, 45],
      [secondId, 4, -30],
    ]) {
      expect(update).toHaveBeenCalledWith({
        where: { id },
        data: expect.objectContaining({ zIndex, rotation }),
      });
    }
  });

  it('stacks new widgets by their request order above the current maximum', async () => {
    const { service, createMany } = setup([
      { id: firstId, zIndex: 9, rotation: 10 },
      { id: secondId, zIndex: 3, rotation: 20 },
    ]);
    await service.saveDesign(screenId, {
      widgets: [
        widget(newId),
        widget(secondId),
        widget(explicitId, { zIndex: 50 }),
        widget(),
      ],
    });
    expect(createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ id: newId, zIndex: 10, rotation: 0 }),
        expect.objectContaining({ id: explicitId, zIndex: 50 }),
        expect.objectContaining({
          id: expect.any(String),
          zIndex: 12,
          rotation: 0,
        }),
      ],
    });
  });

  it('honors explicit values including zero for existing and new widgets', async () => {
    const { service, update, createMany } = setup([
      { id: firstId, zIndex: 9, rotation: 45 },
    ]);
    await service.saveDesign(screenId, {
      widgets: [
        widget(firstId, { zIndex: 0, rotation: 0 }),
        widget(newId, { zIndex: -2, rotation: 30 }),
      ],
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: firstId },
      data: expect.objectContaining({ zIndex: 0, rotation: 0 }),
    });
    expect(createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ id: newId, zIndex: -2, rotation: 30 })],
    });
  });

  it('starts at zero on an empty screen', async () => {
    const { service, createMany } = setup([]);
    await service.saveDesign(screenId, {
      widgets: [widget(firstId), widget(secondId)],
    });
    expect(createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ id: firstId, zIndex: 0 }),
        expect.objectContaining({ id: secondId, zIndex: 1 }),
      ],
    });
  });
});
