import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AgentGatewayService } from '../designer-agent/agent-gateway.service';
import { ProjectLocalizationService } from './project-localization.service';

const projectId = '10000000-0000-4000-8000-000000000001';

function createService() {
  const tx = {
    project: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: projectId }),
    },
    projectLanguage: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ locale: 'vi' }, { locale: 'en' }]),
    },
    projectGlossaryTerm: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const prisma = {
    project: { findUnique: jest.fn().mockResolvedValue({ id: projectId }) },
    $transaction: jest.fn().mockImplementation((callback) => callback(tx)),
    projectGlossaryTerm: tx.projectGlossaryTerm,
  };
  const service = new ProjectLocalizationService(
    prisma as unknown as PrismaService,
    {} as AgentGatewayService,
  );
  return { service, tx, prisma };
}

describe('ProjectLocalizationService glossary', () => {
  it('rejects duplicate keys before writing anything', async () => {
    const { service, prisma } = createService();

    await expect(
      service.putGlossary(projectId, {
        terms: [
          { key: 'pump', texts: { vi: 'Bơm' } },
          { key: 'pump', texts: { en: 'Pump' } },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects texts for a locale that is not a project language', async () => {
    const { service, tx } = createService();

    await expect(
      service.putGlossary(projectId, {
        terms: [{ key: 'pump', texts: { ja: 'ポンプ' } }],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(tx.projectGlossaryTerm.deleteMany).not.toHaveBeenCalled();
  });

  it('replaces the glossary and keeps only trimmed, non-empty texts', async () => {
    const { service, tx } = createService();

    await service.putGlossary(projectId, {
      terms: [
        { key: 'pump', texts: { vi: '  Bơm  ', en: '   ' } },
        { key: 'tank', texts: {} },
      ],
    });

    expect(tx.projectGlossaryTerm.deleteMany).toHaveBeenCalledWith({
      where: { projectId },
    });
    expect(tx.projectGlossaryTerm.createMany).toHaveBeenCalledWith({
      data: [
        { projectId, key: 'pump', texts: { vi: 'Bơm' }, sortOrder: 0 },
        { projectId, key: 'tank', texts: {}, sortOrder: 1 },
      ],
    });
  });
});
