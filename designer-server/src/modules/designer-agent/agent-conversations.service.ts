import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';

export const PLAN_APPROVAL_TTL_MS = 30 * 60 * 1000;
/** Messages returned when a conversation is opened (most recent ones). */
export const CONVERSATION_MESSAGE_LIMIT = 200;
/** Above this a conversation is full and the user starts a new one. */
export const MAX_CONVERSATION_MESSAGES = 400;
/** Previous messages sent to the model as conversation history. */
export const HISTORY_LIMIT = 12;
const TITLE_LENGTH = 80;

/** Conversations belong to one user in one project; they follow the user across screens. */
export interface ConversationOwner {
  projectId: string;
  userId: string;
}

export type AgentTurnStatus = 'DONE' | 'FAILED' | 'CANCELLED';

export interface AssistantReply {
  mode: 'discuss' | 'design';
  content: string;
  model?: string;
  readyToDesign?: boolean;
  designPrompt?: string;
  proposal?: Record<string, unknown>;
}

const conversationSelect = {
  id: true,
  title: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AgentConversationSelect;

/**
 * Persistent chat history of the designer assistant. Every query is scoped to
 * the conversation's project *and* user: conversations are private. Each
 * message remembers the screen it was sent from.
 */
@Injectable()
export class AgentConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Owner of the conversations a user opens from a screen: its project. */
  async ownerOf(screenId: string, userId: string): Promise<ConversationOwner> {
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { projectId: true },
    });
    if (!screen) throw new NotFoundException('Screen not found');
    return { projectId: screen.projectId, userId };
  }

  list(owner: ConversationOwner) {
    return this.prisma.agentConversation.findMany({
      where: owner,
      select: conversationSelect,
      orderBy: { updatedAt: 'desc' },
    });
  }

  create(owner: ConversationOwner, title?: string) {
    return this.prisma.agentConversation.create({
      data: { ...owner, title: this.title(title) },
      select: conversationSelect,
    });
  }

  async rename(owner: ConversationOwner, id: string, title: string) {
    await this.assertOwned(owner, id);
    const next = this.title(title);
    if (!next)
      throw new BadRequestException('Tên cuộc trò chuyện là bắt buộc.');
    return this.prisma.agentConversation.update({
      where: { id },
      data: { title: next },
      select: conversationSelect,
    });
  }

  async remove(owner: ConversationOwner, id: string) {
    await this.assertOwned(owner, id);
    await this.prisma.agentConversation.delete({ where: { id } });
    return { deleted: true };
  }

  async messages(owner: ConversationOwner, id: string) {
    await this.assertOwned(owner, id);
    const rows = await this.prisma.agentMessage.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'desc' },
      take: CONVERSATION_MESSAGE_LIMIT,
      include: { screen: { select: { name: true } } },
    });
    return rows
      .reverse()
      .map(({ screen, ...row }) => ({
        ...row,
        screenName: screen?.name ?? null,
      }));
  }

  async assertOwned(owner: ConversationOwner, id: string) {
    const conversation = await this.prisma.agentConversation.findFirst({
      where: { id, ...owner },
      select: { id: true, title: true },
    });
    if (!conversation)
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện.');
    return conversation;
  }

  /** Records the user's request (RUNNING) before the model is called. */
  async startTurn(
    owner: ConversationOwner,
    input: {
      conversationId: string;
      requestId: string;
      /** Screen the request was sent from. */
      screenId: string;
      mode: 'discuss' | 'design';
      prompt: string;
      imageNames: string[];
      selection: string[];
    },
  ) {
    const conversation = await this.assertOwned(owner, input.conversationId);
    const count = await this.prisma.agentMessage.count({
      where: { conversationId: input.conversationId },
    });
    if (count >= MAX_CONVERSATION_MESSAGES)
      throw new BadRequestException(
        'Cuộc trò chuyện đã quá dài. Hãy tạo cuộc trò chuyện mới.',
      );
    try {
      await this.prisma.$transaction([
        this.prisma.agentMessage.create({
          data: {
            id: input.requestId,
            conversationId: input.conversationId,
            screenId: input.screenId,
            role: 'USER',
            mode: input.mode,
            content: input.prompt,
            status: 'RUNNING',
            imageNames: input.imageNames,
            selection: input.selection,
          },
        }),
        this.prisma.agentConversation.update({
          where: { id: input.conversationId },
          data: {
            updatedAt: new Date(),
            ...(conversation.title ? {} : { title: this.title(input.prompt) }),
          },
        }),
      ]);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Yêu cầu AI này đã được gửi.');
      throw error;
    }
  }

  /**
   * Completed turns before `beforeId`, oldest first, as model history. A user
   * message sent from another screen than `screenId` names that screen, so
   * the model does not confuse the screens of one conversation.
   */
  async history(conversationId: string, beforeId: string, screenId?: string) {
    const rows = await this.prisma.agentMessage.findMany({
      where: { conversationId, status: 'DONE', id: { not: beforeId } },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
      select: {
        role: true,
        content: true,
        screenId: true,
        screen: { select: { name: true } },
      },
    });
    return rows.reverse().map((row) => {
      const content = row.content.slice(0, 8000);
      const elsewhere =
        row.role === 'USER' && screenId && row.screenId !== screenId;
      return {
        role: row.role === 'USER' ? ('user' as const) : ('assistant' as const),
        content: elsewhere
          ? `[Sent from screen "${row.screen?.name ?? 'deleted screen'}"] ${content}`
          : content,
      };
    });
  }

  /** Marks the request done and stores the assistant reply (with its plan approval). */
  async finishTurn(
    conversationId: string,
    requestId: string,
    reply: AssistantReply,
  ) {
    // The reply belongs to the screen its request was sent from.
    const request = await this.prisma.agentMessage.findUnique({
      where: { id: requestId },
      select: { screenId: true },
    });
    const screenId = request?.screenId ?? undefined;
    const planId = reply.readyToDesign ? randomUUID() : undefined;
    const id = randomUUID();
    const [, message] = await this.prisma.$transaction([
      this.prisma.agentMessage.update({
        where: { id: requestId },
        data: { status: 'DONE', error: null },
      }),
      this.prisma.agentMessage.create({
        data: {
          id,
          conversationId,
          screenId,
          role: 'ASSISTANT',
          mode: reply.mode,
          content: reply.content,
          model: reply.model,
          readyToDesign: Boolean(reply.readyToDesign),
          designPrompt: planId ? reply.designPrompt : undefined,
          planId,
          planExpiresAt: planId
            ? new Date(Date.now() + PLAN_APPROVAL_TTL_MS)
            : undefined,
          proposal: reply.proposal as Prisma.InputJsonValue | undefined,
          proposalState: reply.proposal ? 'PENDING' : undefined,
        },
      }),
      this.prisma.agentConversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);
    return message;
  }

  async failTurn(requestId: string, status: AgentTurnStatus, error?: string) {
    await this.prisma.agentMessage.updateMany({
      where: { id: requestId, status: 'RUNNING' },
      data: { status, error: error?.slice(0, 2000) ?? null },
    });
  }

  /** Consumes a plan approval once; it must belong to the owner's conversation and be unexpired. */
  async consumePlan(
    owner: ConversationOwner,
    conversationId: string,
    planId?: string,
  ) {
    if (!planId)
      throw new BadRequestException(
        'Cần thảo luận và duyệt kế hoạch trước khi tạo thiết kế.',
      );
    const now = new Date();
    const { count } = await this.prisma.agentMessage.updateMany({
      where: {
        planId,
        conversationId,
        conversation: owner,
        planUsedAt: null,
        planExpiresAt: { gt: now },
      },
      data: { planUsedAt: now, readyToDesign: false },
    });
    if (count !== 1)
      throw new ConflictException(
        'Kế hoạch không hợp lệ, đã hết hạn, đã được sử dụng hoặc thuộc cuộc trò chuyện khác.',
      );
  }

  /** Makes a consumed plan usable again after its design request failed. */
  async releasePlan(planId: string) {
    await this.prisma.agentMessage.updateMany({
      where: { planId, planUsedAt: { not: null } },
      data: { planUsedAt: null, readyToDesign: true },
    });
  }

  /** Records that the proposal of an assistant message was applied. */
  async markApplied(owner: ConversationOwner, messageId: string) {
    await this.prisma.agentMessage.updateMany({
      where: {
        id: messageId,
        role: 'ASSISTANT',
        proposalState: 'PENDING',
        conversation: owner,
      },
      data: { proposalState: 'APPLIED', appliedAt: new Date() },
    });
  }

  private title(value?: string) {
    const text = value?.replace(/\s+/g, ' ').trim();
    if (!text) return undefined;
    return text.length > TITLE_LENGTH
      ? `${text.slice(0, TITLE_LENGTH - 1)}…`
      : text;
  }
}
