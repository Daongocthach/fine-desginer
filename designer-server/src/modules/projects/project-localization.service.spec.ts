import { BadGatewayException } from '@nestjs/common';
import { TranslationStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AgentGatewayService } from '../designer-agent/agent-gateway.service';
import { DocumentsService } from '../hmi/documents.service';
import { ProjectLocalizationService } from './project-localization.service';

const projectId = '10000000-0000-4000-8000-000000000001';
const widgetId = '50000000-0000-4000-8000-000000000001';

function createService(options?: {
  translationStatus?: TranslationStatus;
  aiValue?: string;
}) {
  const upsert = jest.fn().mockResolvedValue({});
  const widget = {
    id: widgetId,
    config: { text: 'Nhiệt độ: {{value}} °C' },
    translations:
      options?.translationStatus === undefined
        ? []
        : [
            {
              property: 'text',
              locale: 'en',
              value: 'Temperature: {{value}} °C',
              sourceValue: 'Cũ',
              status: options.translationStatus,
            },
          ],
  };
  const prisma = {
    project: {
      findUnique: jest.fn().mockResolvedValue({
        languages: [
          { locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
          { locale: 'en', displayName: 'English', isDefault: false },
        ],
        screens: [{ widgets: [widget] }],
      }),
    },
    $transaction: jest.fn().mockImplementation((callback) =>
      callback({
        widget: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ id: widgetId, config: widget.config }]),
        },
        widgetTranslation: {
          findUnique: jest
            .fn()
            .mockResolvedValue(
              options?.translationStatus
                ? { status: options.translationStatus }
                : null,
            ),
          upsert,
        },
      }),
    ),
  };
  const gateway = {
    complete: jest.fn().mockResolvedValue({
      model: 'test-model',
      content: JSON.stringify({
        translations: [
          {
            widgetId,
            property: 'text',
            locale: 'en',
            value: options?.aiValue ?? 'Temperature: {{value}} °C',
          },
        ],
      }),
    }),
  };
  return {
    service: new ProjectLocalizationService(
      prisma as unknown as PrismaService,
      gateway as unknown as AgentGatewayService,
    ),
    gateway,
    upsert,
  };
}

describe('ProjectLocalizationService', () => {
  it('translates missing strings and persists source snapshots', async () => {
    const { service, gateway, upsert } = createService();

    await expect(service.aiTranslate(projectId, {})).resolves.toEqual({
      translated: 1,
      model: 'test-model',
    });
    expect(gateway.complete).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          widgetId,
          locale: 'en',
          sourceValue: 'Nhiệt độ: {{value}} °C',
          status: TranslationStatus.AI,
        }),
      }),
    );
  });

  it('does not overwrite stale manual translations by default', async () => {
    const { service, gateway, upsert } = createService({
      translationStatus: TranslationStatus.MANUAL,
    });

    await expect(service.aiTranslate(projectId, {})).resolves.toEqual({
      translated: 0,
      model: null,
    });
    expect(gateway.complete).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('promotes a fully translated language into canonical widget config', async () => {
    const widgetUpdate = jest.fn().mockResolvedValue({});
    const tx = {
      project: { findUniqueOrThrow: jest.fn().mockResolvedValue({}) },
      projectLanguage: {
        findMany: jest.fn().mockResolvedValue([
          { locale: 'vi', isDefault: true },
          { locale: 'en', isDefault: false },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        upsert: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      widget: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: widgetId,
            config: { text: 'Nhiệt độ' },
            translations: [
              {
                property: 'text',
                locale: 'en',
                value: 'Temperature',
                sourceValue: 'Nhiệt độ',
                status: TranslationStatus.MANUAL,
              },
            ],
          },
        ]),
        update: widgetUpdate,
      },
      screen: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      widgetTranslation: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        upsert: jest.fn().mockResolvedValue({}),
      },
    };
    const prisma = {
      $transaction: jest.fn().mockImplementation((callback) => callback(tx)),
      project: {
        findUnique: jest.fn().mockResolvedValue({ id: projectId }),
      },
      projectLanguage: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new ProjectLocalizationService(
      prisma as unknown as PrismaService,
      {} as AgentGatewayService,
    );

    await service.putLanguages(projectId, {
      languages: [
        { locale: 'vi', displayName: 'Tiếng Việt', isDefault: false },
        { locale: 'en', displayName: 'English', isDefault: true },
      ],
    });

    expect(widgetUpdate).toHaveBeenCalledWith({
      where: { id: widgetId },
      data: { config: { text: 'Temperature' } },
    });
    // Open editors of the project must reload the promoted texts.
    expect(tx.screen.updateMany).toHaveBeenCalledWith({
      where: { projectId },
      data: { designVersion: { increment: 1 } },
    });
    expect(tx.widgetTranslation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          value: 'Temperature',
          sourceValue: 'Temperature',
          status: TranslationStatus.SOURCE,
        }),
      }),
    );
  });

  function createBulkService(config: Record<string, unknown>) {
    const upsert = jest.fn().mockResolvedValue({});
    const widgetUpdate = jest.fn().mockResolvedValue({});
    const tx = {
      projectLanguage: {
        findMany: jest.fn().mockResolvedValue([
          { locale: 'vi', isDefault: true },
          { locale: 'en', isDefault: false },
        ]),
      },
      widget: {
        findMany: jest.fn().mockResolvedValue([{ id: widgetId, config }]),
        update: widgetUpdate,
      },
      screen: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      widgetTranslation: { upsert },
    };
    const prisma = {
      $transaction: jest.fn().mockImplementation((callback) => callback(tx)),
    };
    const documents = {
      applySourceTexts: jest.fn().mockResolvedValue(undefined),
    };
    const service = new ProjectLocalizationService(
      prisma as unknown as PrismaService,
      {} as AgentGatewayService,
      documents as unknown as DocumentsService,
    );
    return { service, upsert, widgetUpdate, documents, tx };
  }

  it('edits the widget source text when the default locale changes', async () => {
    const config = { text: 'Nguồn' };
    const { service, upsert, widgetUpdate, documents, tx } =
      createBulkService(config);

    await service.bulkUpsert(projectId, {
      translations: [
        { widgetId, property: 'text', locale: 'en', value: 'Other' },
        { widgetId, property: 'text', locale: 'vi', value: 'Khác' },
      ],
    });

    expect(widgetUpdate).toHaveBeenCalledWith({
      where: { id: widgetId },
      data: { config: { text: 'Khác' } },
    });
    expect(config.text).toBe('Nguồn');
    expect(tx.screen.updateMany).toHaveBeenCalledWith({
      where: { widgets: { some: { id: { in: [widgetId] } } } },
      data: { designVersion: { increment: 1 } },
    });
    expect(documents.applySourceTexts).toHaveBeenCalledWith(tx, [
      { widgetId, property: 'text', value: 'Khác' },
    ]);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { value: 'Khác', sourceValue: 'Khác', status: 'SOURCE' },
      }),
    );
    // Translations in the same batch are pinned to the new source text.
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { value: 'Other', sourceValue: 'Khác', status: 'MANUAL' },
      }),
    );
  });

  it('rejects a default-locale edit that drops placeholders', async () => {
    const { service, upsert, widgetUpdate } = createBulkService({
      text: 'Nhiệt độ: {{value}}',
    });

    await expect(
      service.bulkUpsert(projectId, {
        translations: [
          { widgetId, property: 'text', locale: 'vi', value: 'Nhiệt độ' },
        ],
      }),
    ).rejects.toThrow('must preserve placeholders');
    expect(upsert).not.toHaveBeenCalled();
    expect(widgetUpdate).not.toHaveBeenCalled();
  });

  it('rejects AI output that changes placeholders', async () => {
    const { service, upsert } = createService({
      aiValue: 'Temperature: °C',
    });

    await expect(service.aiTranslate(projectId, {})).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    expect(upsert).not.toHaveBeenCalled();
  });
});
