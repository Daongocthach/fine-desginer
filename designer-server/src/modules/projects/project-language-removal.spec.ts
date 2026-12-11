import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { removeProjectLanguages } from './project-language-removal';

const projectId = '10000000-0000-4000-8000-000000000001';

function makeTx(options: {
  widgetActions?: unknown[];
  handlers?: unknown[];
} = {}) {
  const tx = {
    widgetAction: {
      findMany: jest.fn().mockResolvedValue(options.widgetActions ?? []),
    },
    eventHandler: {
      findMany: jest.fn().mockResolvedValue(options.handlers ?? []),
    },
    projectLanguage: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    $executeRaw: jest.fn().mockResolvedValue(0),
  };
  return { tx, client: tx as unknown as Prisma.TransactionClient };
}

describe('removeProjectLanguages', () => {
  it('does nothing when no language is removed', async () => {
    const { tx, client } = makeTx();
    await removeProjectLanguages(client, projectId, []);
    expect(tx.widgetAction.findMany).not.toHaveBeenCalled();
    expect(tx.projectLanguage.deleteMany).not.toHaveBeenCalled();
  });

  it('deletes the languages and strips their glossary texts', async () => {
    const { tx, client } = makeTx({
      widgetActions: [
        {
          event: 'CLICK',
          config: { locale: 'vi' },
          widget: { name: 'BtnVi', screen: { name: 'Main' } },
        },
      ],
    });
    await removeProjectLanguages(client, projectId, ['en']);
    expect(tx.projectLanguage.deleteMany).toHaveBeenCalledWith({
      where: { projectId, locale: { in: ['en'] } },
    });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw.mock.calls[0]).toContain('en');
  });

  it('refuses while a SET_LANGUAGE action switches to a removed language', async () => {
    const { tx, client } = makeTx({
      widgetActions: [
        {
          event: 'CLICK',
          config: { locale: 'EN' },
          widget: { name: 'BtnEn', screen: { name: 'Main' } },
        },
      ],
      handlers: [
        { event: 'SCREEN_OPEN', config: { locale: 'en' }, screen: null },
      ],
    });
    const error = await removeProjectLanguages(client, projectId, [
      'en',
    ]).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'LANGUAGE_IN_USE',
      usages: [
        { locale: 'EN', screenName: 'Main', widgetName: 'BtnEn', event: 'CLICK' },
        { locale: 'en', screenName: null, widgetName: null, event: 'SCREEN_OPEN' },
      ],
    });
    expect(tx.projectLanguage.deleteMany).not.toHaveBeenCalled();
  });
});
