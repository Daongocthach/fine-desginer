import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  AgentConversationsService,
  MAX_CONVERSATION_MESSAGES,
  PLAN_APPROVAL_TTL_MS,
} from './agent-conversations.service';

describe('AgentConversationsService', () => {
  const screenId = '10000000-0000-4000-8000-000000000009';
  const owner = {
    projectId: '10000000-0000-4000-8000-000000000001',
    userId: '20000000-0000-4000-8000-000000000002',
  };
  const conversationId = '30000000-0000-4000-8000-000000000003';
  const requestId = '40000000-0000-4000-8000-000000000004';
  const planId = '50000000-0000-4000-8000-000000000005';

  function setup() {
    const prisma = {
      agentConversation: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: conversationId, title: null }),
        create: jest.fn((args: unknown) => args),
        update: jest.fn((args: unknown) => args),
        delete: jest.fn(),
      },
      agentMessage: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn((args: { data: Record<string, unknown> }) => args.data),
        update: jest.fn((args: unknown) => args),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({ screenId }),
      },
      $transaction: jest.fn((operations: unknown[]) => Promise.all(operations)),
    };
    const service = new AgentConversationsService(
      prisma as unknown as PrismaService,
    );
    return { prisma, service };
  }

  it('lists only the owner conversations, most recent first', async () => {
    const { prisma, service } = setup();
    await service.list(owner);
    expect(prisma.agentConversation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: owner,
        orderBy: { updatedAt: 'desc' },
      }),
    );
  });

  it('hides conversations of other users or projects', async () => {
    const { prisma, service } = setup();
    prisma.agentConversation.findFirst.mockResolvedValueOnce(null);
    await expect(service.messages(owner, conversationId)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.agentConversation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: conversationId, ...owner } }),
    );
  });

  it('stores the request as a RUNNING user message and titles a new conversation', async () => {
    const { prisma, service } = setup();
    const prompt = `  Tạo màn hình   giám sát ${'x'.repeat(120)}`;
    await service.startTurn(owner, {
      conversationId,
      requestId,
      screenId,
      mode: 'discuss',
      prompt,
      imageNames: ['a.png'],
      selection: [requestId],
    });
    expect(prisma.agentMessage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: requestId,
        role: 'USER',
        status: 'RUNNING',
        imageNames: ['a.png'],
        selection: [requestId],
      }),
    });
    const title = (
      prisma.agentConversation.update.mock.calls[0][0] as {
        data: { title: string };
      }
    ).data.title;
    expect(title.startsWith('Tạo màn hình giám sát')).toBe(true);
    expect(title).toHaveLength(80);
  });

  it('rejects a full conversation and a replayed request id', async () => {
    const { prisma, service } = setup();
    const turn = {
      conversationId,
      requestId,
      screenId,
      mode: 'discuss' as const,
      prompt: 'x',
      imageNames: [],
      selection: [],
    };
    prisma.agentMessage.count.mockResolvedValueOnce(MAX_CONVERSATION_MESSAGES);
    await expect(service.startTurn(owner, turn)).rejects.toThrow(
      BadRequestException,
    );
    prisma.$transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.startTurn(owner, turn)).rejects.toThrow(
      ConflictException,
    );
  });

  it('issues a 30 minute plan with a ready discussion reply', async () => {
    const { prisma, service } = setup();
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now);
    await service.finishTurn(conversationId, requestId, {
      mode: 'discuss',
      content: 'Kế hoạch',
      readyToDesign: true,
      designPrompt: 'Tạo màn hình',
    });
    const data = (
      prisma.agentMessage.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
      }
    ).data;
    expect(data).toMatchObject({
      role: 'ASSISTANT',
      readyToDesign: true,
      designPrompt: 'Tạo màn hình',
      planId: expect.any(String),
      planExpiresAt: new Date(now + PLAN_APPROVAL_TTL_MS),
    });
    expect(prisma.agentMessage.update).toHaveBeenCalledWith({
      where: { id: requestId },
      data: { status: 'DONE', error: null },
    });
    jest.restoreAllMocks();
  });

  it('consumes a plan once, only within the owner conversation and before expiry', async () => {
    const { prisma, service } = setup();
    await service.consumePlan(owner, conversationId, planId);
    expect(prisma.agentMessage.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        planId,
        conversationId,
        conversation: owner,
        planUsedAt: null,
        planExpiresAt: { gt: expect.any(Date) },
      }),
      data: expect.objectContaining({ planUsedAt: expect.any(Date) }),
    });
    prisma.agentMessage.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.consumePlan(owner, conversationId, planId),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.consumePlan(owner, conversationId, undefined),
    ).rejects.toThrow(BadRequestException);
  });

  it('marks only a pending proposal of the owner as applied', async () => {
    const { prisma, service } = setup();
    await service.markApplied(owner, requestId);
    expect(prisma.agentMessage.updateMany).toHaveBeenCalledWith({
      where: {
        id: requestId,
        role: 'ASSISTANT',
        proposalState: 'PENDING',
        conversation: owner,
      },
      data: { proposalState: 'APPLIED', appliedAt: expect.any(Date) },
    });
  });
});
