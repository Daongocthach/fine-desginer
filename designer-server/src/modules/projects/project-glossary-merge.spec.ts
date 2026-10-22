import { PrismaService } from '../../database/prisma.service';
import { AgentGatewayService } from '../designer-agent/agent-gateway.service';
import { ProjectLocalizationService } from './project-localization.service';

const projectId = '10000000-0000-4000-8000-000000000001';

/** In-memory glossary rows behind the transaction client. */
function setup(rows: { key: string; texts: Record<string, string> }[]) {
  const terms = rows.map((row, index) => ({
    id: `id-${row.key}`,
    sortOrder: index,
    ...row,
  }));
  const tx = {
    project: { findUniqueOrThrow: jest.fn().mockResolvedValue({}) },
    projectLanguage: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { locale: 'vi' },
          { locale: 'en' },
          { locale: 'zh' },
        ]),
    },
    projectGlossaryTerm: {
      findMany: jest.fn(async () => terms.map((term) => ({ ...term }))),
      create: jest.fn(async ({ data }) => {
        const row = { id: `id-${data.key}`, ...data };
        terms.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }) => {
        Object.assign(
          terms.find((term) => term.id === where.id)!,
          data,
        );
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        Object.assign(
          terms.find((term) => term.key === where.key)!,
          data,
        );
      }),
      deleteMany: jest.fn(async ({ where }) => {
        for (const key of where.key.in)
          terms.splice(
            terms.findIndex((term) => term.key === key),
            1,
          );
      }),
    },
  };
  const prisma = {
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const service = new ProjectLocalizationService(
    prisma as unknown as PrismaService,
    {} as AgentGatewayService,
  );
  return { service, terms };
}

describe('glossary merge of agent proposals', () => {
  it('adds terms and fills only empty texts, then reverts exactly', async () => {
    const { service, terms } = setup([
      { key: 'start', texts: { vi: 'Khởi động', en: 'Run' } },
    ]);
    const undo = await service.mergeGlossary(projectId, [
      // "Run" was typed by the user: kept; zh was empty: filled.
      { key: 'start', texts: { en: 'Start', zh: '启动' } },
      {
        key: 'lich_su',
        texts: { vi: 'Lịch sử', en: 'History', fr: 'Histoire' },
      },
    ]);
    expect(terms.map((term) => [term.key, term.texts])).toEqual([
      ['start', { vi: 'Khởi động', en: 'Run', zh: '启动' }],
      ['lich_su', { vi: 'Lịch sử', en: 'History' }],
    ]);
    expect(undo).toEqual({
      created: ['lich_su'],
      previous: [{ key: 'start', texts: { vi: 'Khởi động', en: 'Run' } }],
    });

    await service.revertGlossaryMerge(projectId, undo);
    expect(terms.map((term) => [term.key, term.texts])).toEqual([
      ['start', { vi: 'Khởi động', en: 'Run' }],
    ]);
  });

  it('refuses invalid keys', async () => {
    const { service } = setup([]);
    await expect(
      service.mergeGlossary(projectId, [{ key: '1 bad', texts: { vi: 'x' } }]),
    ).rejects.toThrow('Invalid glossary key');
  });
});
