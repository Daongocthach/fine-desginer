import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { PrismaService } from '../../database/prisma.service';
import { ScreensService } from '../screens/screens.service';
import { TagsService } from '../tags/tags.service';
import { AgentConversationsService } from './agent-conversations.service';
import { AgentGatewayService } from './agent-gateway.service';
import { DEFAULT_AGENT_SKILLS } from './agent-skills';
import { ApplyAgentProposalDto } from './dto/agent-design-operation.dto';
import { ChatAgentDto } from './dto/chat-agent.dto';
import { ValidateAgentDesignDto } from './dto/validate-agent-design.dto';
import { type AgentStep } from './tools/agent-loop';
import { isQuickCommand } from './tools/quick-commands';

import { AgentDiscussion } from './agent-discussion';
import { AgentIntegrations } from './agent-integrations';
import { AgentProposalApplier } from './agent-proposal-applier';
import { AgentProposalValidator } from './agent-proposal-validator';
import { AgentProposals } from './agent-proposals';
import { isAbortError, type RunningRequest } from './designer-agent.types';

/** Draft of one screen and the tool context that edits it. */
export type AgentWorkspace = Awaited<
  ReturnType<DesignerAgentService['createWorkspace']>
>;

@Injectable()
export class DesignerAgentService {
  /** Requests in progress by conversation: one per conversation, conversations run in parallel. */
  private readonly running = new Map<string, RunningRequest>();
  /** Accepted work belongs to the server, even after the HTTP client disconnects. */
  private readonly jobs = new Map<
    string,
    {
      screenId: string;
      projectId: string;
      userId: string;
      dto: ChatAgentDto;
      status: 'SAVING' | 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED';
      result?: Awaited<ReturnType<DesignerAgentService['chat']>>;
      error?: string;
    }
  >();
  private readonly workers = new Set<string>();

  async submit(screenId: string, userId: string, dto: ChatAgentDto) {
    const owner = await this.conversations.ownerOf(screenId, userId);
    await this.conversations.assertOwned(owner, dto.conversationId);
    const existing = this.jobs.get(dto.requestId);
    if (existing) {
      if (
        existing.projectId !== owner.projectId ||
        existing.userId !== userId ||
        existing.dto.conversationId !== dto.conversationId
      )
        throw new NotFoundException('Request not found');
      if (existing.status === 'SAVING')
        throw new ConflictException('Yêu cầu đang được lưu.');
      return { requestId: dto.requestId };
    }
    const waiting = [...this.jobs.values()].filter(
      (job) =>
        job.dto.conversationId === dto.conversationId &&
        (job.status === 'SAVING' ||
          job.status === 'QUEUED' ||
          job.status === 'RUNNING'),
    );
    if (waiting.length >= 20)
      throw new BadRequestException('Tối đa 20 yêu cầu đang chờ.');
    // Reserve synchronously before persistence so duplicate submissions cannot
    // start a second model call. The worker starts only after the row is saved.
    const job = {
      screenId,
      projectId: owner.projectId,
      userId,
      dto,
      status: 'SAVING' as 'SAVING' | 'QUEUED',
    };
    this.jobs.set(dto.requestId, job);
    try {
      await this.conversations.startTurn(owner, {
        conversationId: dto.conversationId,
        requestId: dto.requestId,
        screenId,
        mode: dto.mode === 'auto' ? 'design' : dto.mode,
        prompt: dto.prompt,
        imageNames: dto.imageNames ?? [],
        selection: dto.selection ?? [],
      });
    } catch (error) {
      this.jobs.delete(dto.requestId);
      void this.work(dto.conversationId);
      throw error;
    }
    job.status = 'QUEUED';
    void this.work(dto.conversationId);
    return { requestId: dto.requestId };
  }

  /** Result of a request, polled from any screen of its project. */
  async job(screenId: string, userId: string, requestId: string) {
    const { projectId } = await this.conversations.ownerOf(screenId, userId);
    const job = this.jobs.get(requestId);
    if (!job || job.projectId !== projectId || job.userId !== userId)
      throw new NotFoundException('Request not found');
    return { status: job.status, result: job.result, error: job.error };
  }

  private async work(conversationId: string) {
    if (this.workers.has(conversationId)) return;
    this.workers.add(conversationId);
    try {
      for (;;) {
        const waiting = [...this.jobs.values()].filter(
          (job) =>
            job.dto.conversationId === conversationId &&
            (job.status === 'QUEUED' || job.status === 'SAVING'),
        );
        const job =
          waiting.find((job) => job.status === 'QUEUED' && job.dto.priority) ??
          waiting[0];
        if (!job || job.status === 'SAVING') break;
        job.status = 'RUNNING';
        try {
          job.result = await this.chat(job.screenId, job.userId, job.dto, true);
          job.status = 'DONE';
        } catch (error) {
          job.status = (['CANCELLED'] as string[]).includes(job.status)
            ? 'CANCELLED'
            : 'FAILED';
          job.error =
            error instanceof Error ? error.message : 'Yêu cầu AI thất bại.';
          await this.conversations
            .failTurn(job.dto.requestId, job.status, job.error)
            .catch(() => undefined);
        }
        job.dto.images = undefined;
        // History stays in PostgreSQL; only short-lived polling results stay in memory.
        const requestId = job.dto.requestId;
        const timer = setTimeout(
          () => this.jobs.delete(requestId),
          60 * 60 * 1000,
        );
        timer.unref();
      }
    } finally {
      this.workers.delete(conversationId);
    }
  }

  private readonly validator: AgentProposalValidator;
  private readonly integrations: AgentIntegrations;
  private readonly applier: AgentProposalApplier;
  private readonly proposals: AgentProposals;
  private readonly discussion: AgentDiscussion;

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AgentGatewayService,
    private readonly conversations: AgentConversationsService,
    private readonly screens?: ScreensService,
    @Optional() private readonly tags?: TagsService,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {
    // Routed through this.validate so the service stays the single entry point.
    const validate: DesignerAgentService['validate'] = (...args) =>
      this.validate(...args);
    this.validator = new AgentProposalValidator(prisma);
    this.integrations = new AgentIntegrations(moduleRef);
    this.applier = new AgentProposalApplier(
      prisma,
      conversations,
      this.validator,
      this.integrations,
      validate,
      screens,
      tags,
    );
    this.proposals = new AgentProposals(
      prisma,
      gateway,
      this.validator,
      this.integrations,
      validate,
    );
    this.discussion = new AgentDiscussion(gateway);
  }

  async settings(screenId: string) {
    // 404 for an unknown screen.
    await this.conversations.ownerOf(screenId, '');
    return {
      ...(await this.gateway.status()),
      defaultSkills: DEFAULT_AGENT_SKILLS,
    };
  }

  /** Remaining AI provider quota (9Router dashboard), for the screen's agent panel. */
  async usage(screenId: string) {
    // 404 for an unknown screen.
    await this.conversations.ownerOf(screenId, '');
    return this.gateway.usage();
  }

  cancelConversation(
    projectId: string,
    userId: string,
    conversationId: string,
  ) {
    for (const [requestId, job] of this.jobs) {
      if (
        job.dto.conversationId === conversationId &&
        job.projectId === projectId &&
        job.userId === userId
      )
        this.cancelRequest(projectId, userId, requestId);
    }
    const current = this.running.get(conversationId);
    if (current) this.cancelRequest(projectId, userId, current.requestId);
  }

  /** Stops a request of the user, from any screen of its project. */
  async cancel(screenId: string, userId: string, requestId: string) {
    const { projectId } = await this.conversations.ownerOf(screenId, userId);
    return this.cancelRequest(projectId, userId, requestId);
  }

  private cancelRequest(projectId: string, userId: string, requestId: string) {
    const job = this.jobs.get(requestId);
    if (
      job &&
      job.projectId === projectId &&
      job.userId === userId &&
      (job.status === 'QUEUED' || job.status === 'RUNNING')
    ) {
      const queued = job.status === 'QUEUED';
      job.status = 'CANCELLED';
      if (queued) {
        void this.conversations
          .failTurn(requestId, 'CANCELLED')
          .catch(() => undefined);
        return { cancelled: true };
      }
    }
    for (const [conversationId, current] of this.running) {
      if (
        current.requestId !== requestId ||
        current.projectId !== projectId ||
        current.userId !== userId
      )
        continue;
      this.running.delete(conversationId);
      current.controller.abort();
      return { cancelled: true };
    }
    return { cancelled: false };
  }

  /**
   * Messages of a conversation. A RUNNING request that this server no longer
   * runs (restart, crash) is reported as interrupted instead of running forever.
   */
  async messages(screenId: string, userId: string, conversationId: string) {
    const rows = await this.conversations.messages(
      await this.conversations.ownerOf(screenId, userId),
      conversationId,
    );
    const active = this.running.get(conversationId)?.requestId;
    return rows.map((row) =>
      this.jobs.get(row.id)?.status === 'QUEUED'
        ? { ...row, status: 'QUEUED' }
        : row.status === 'RUNNING' && row.id !== active
          ? { ...row, status: 'FAILED', error: 'Yêu cầu AI đã bị gián đoạn.' }
          : row,
    );
  }

  /** Conversation ids of the user's requests in progress in a project. */
  runningConversations(projectId: string, userId: string) {
    const requests = new Map<
      string,
      { conversationId: string; requestId: string }
    >();
    for (const [conversationId, request] of this.running) {
      if (request.projectId === projectId && request.userId === userId)
        requests.set(request.requestId, {
          conversationId,
          requestId: request.requestId,
        });
    }
    for (const [requestId, job] of this.jobs) {
      if (
        job.projectId === projectId &&
        job.userId === userId &&
        (job.status === 'QUEUED' || job.status === 'RUNNING')
      )
        requests.set(requestId, {
          conversationId: job.dto.conversationId,
          requestId,
        });
    }
    return [...requests.values()];
  }

  async chat(
    screenId: string,
    userId: string,
    dto: ChatAgentDto,
    recorded = false,
  ) {
    const owner = await this.conversations.ownerOf(screenId, userId);
    if (this.running.has(dto.conversationId))
      throw new ConflictException(
        'Cuộc trò chuyện đang có yêu cầu AI. Vui lòng chờ hoàn tất.',
      );
    const request: RunningRequest = {
      requestId: dto.requestId,
      screenId,
      projectId: owner.projectId,
      userId,
      controller: new AbortController(),
      steps: [],
    };
    this.running.set(dto.conversationId, request);
    let started = false;
    let planConsumed = false;
    try {
      if (!recorded)
        await this.conversations.startTurn(owner, {
          conversationId: dto.conversationId,
          requestId: dto.requestId,
          screenId,
          // History stores the two message kinds; an auto request is a design request.
          mode: dto.mode === 'auto' ? 'design' : dto.mode,
          prompt: dto.prompt,
          imageNames: dto.imageNames ?? [],
          selection: dto.selection ?? [],
        });
      started = true;
      const history = await this.conversations.history(
        dto.conversationId,
        dto.requestId,
        screenId,
      );

      // Slash commands run the tools directly: no model, works offline.
      if (dto.mode !== 'design' && isQuickCommand(dto.prompt)) {
        const outcome = await this.proposals.quickCommand(screenId, dto);
        request.controller.signal.throwIfAborted();
        if (outcome.kind === 'answer') {
          const saved = await this.conversations.finishTurn(
            dto.conversationId,
            dto.requestId,
            { mode: 'discuss', content: outcome.message },
          );
          return {
            kind: 'message' as const,
            messageId: saved.id,
            message: outcome.message,
            readyToDesign: false,
            revision: dto.revision,
          };
        }
        const saved = await this.conversations.finishTurn(
          dto.conversationId,
          dto.requestId,
          {
            mode: 'design',
            content: outcome.normalizedProposal.assistantMessage,
            model: outcome.model,
            proposal: outcome as unknown as Record<string, unknown>,
          },
        );
        return { ...outcome, messageId: saved.id, proposalState: 'PENDING' };
      }

      if (dto.mode === 'discuss') {
        const greeting = this.discussion.greeting(dto.prompt);
        const answer = greeting
          ? { message: greeting, readyToDesign: false, model: undefined }
          : await this.discussion.discussMessage(
              dto,
              history,
              request.controller.signal,
            );
        request.controller.signal.throwIfAborted();
        const saved = await this.conversations.finishTurn(
          dto.conversationId,
          dto.requestId,
          {
            mode: 'discuss',
            content: answer.message,
            model: answer.model,
            readyToDesign: answer.readyToDesign,
            designPrompt: dto.prompt,
          },
        );
        return {
          kind: 'message' as const,
          messageId: saved.id,
          message: answer.message,
          readyToDesign: answer.readyToDesign,
          ...(saved.planId
            ? { planId: saved.planId, planExpiresAt: saved.planExpiresAt }
            : {}),
          ...(answer.model ? { model: answer.model } : {}),
          revision: dto.revision,
        };
      }

      // Auto requests are their own approval: sending the request is the
      // consent, and the proposal is still only applied by the client.
      if (dto.mode === 'design') {
        await this.conversations.consumePlan(
          owner,
          dto.conversationId,
          dto.approvedPlanId,
        );
        planConsumed = true;
      }
      const proposal = this.proposals.useAgentLoop()
        ? await this.proposals.loopProposal(screenId, dto, history, request)
        : await this.proposals.designProposal(
            screenId,
            dto,
            history,
            request.controller.signal,
          );
      request.controller.signal.throwIfAborted();
      if (proposal.kind === 'answer') {
        const saved = await this.conversations.finishTurn(
          dto.conversationId,
          dto.requestId,
          { mode: 'discuss', content: proposal.message, model: proposal.model },
        );
        return {
          kind: 'message' as const,
          messageId: saved.id,
          message: proposal.message,
          readyToDesign: false,
          model: proposal.model,
          ...('outline' in proposal && proposal.outline
            ? { outline: proposal.outline }
            : {}),
          revision: dto.revision,
        };
      }
      const saved = await this.conversations.finishTurn(
        dto.conversationId,
        dto.requestId,
        {
          mode: 'design',
          content: proposal.normalizedProposal.assistantMessage,
          model: proposal.model,
          proposal: proposal as unknown as Record<string, unknown>,
        },
      );
      return { ...proposal, messageId: saved.id, proposalState: 'PENDING' };
    } catch (error) {
      if (started) {
        const cancelled =
          isAbortError(error) || request.controller.signal.aborted;
        await this.conversations
          .failTurn(
            dto.requestId,
            cancelled ? 'CANCELLED' : 'FAILED',
            cancelled
              ? undefined
              : error instanceof Error
                ? error.message
                : undefined,
          )
          .catch(() => undefined);
        // A failed design keeps its plan so the user can start it again.
        if (planConsumed && dto.approvedPlanId)
          await this.conversations
            .releasePlan(dto.approvedPlanId)
            .catch(() => undefined);
      }
      throw error;
    } finally {
      if (this.running.get(dto.conversationId) === request)
        this.running.delete(dto.conversationId);
    }
  }

  /** Steps of a request in progress (the user's own), from any screen of its project. */
  async progress(screenId: string, userId: string, requestId: string) {
    const { projectId } = await this.conversations.ownerOf(screenId, userId);
    for (const request of this.running.values())
      if (
        request.requestId === requestId &&
        request.projectId === projectId &&
        request.userId === userId
      )
        return { running: true, steps: request.steps };
    const job = this.jobs.get(requestId);
    return {
      running: Boolean(
        job &&
        job.projectId === projectId &&
        job.userId === userId &&
        (job.status === 'QUEUED' || job.status === 'RUNNING'),
      ),
      steps: [] as AgentStep[],
    };
  }

  /**
   * Draft and tool context of the stored screen for an external agent (MCP).
   * The caller keeps it between tool calls; nothing is stored until the
   * resulting proposal is applied.
   */
  createWorkspace(screenId: string) {
    return this.proposals.agentWorkspace(screenId);
  }

  /** Proposal of a workspace draft, in the shape `apply` accepts. */
  reviewWorkspace(workspace: AgentWorkspace, message: string) {
    return this.proposals.proposalFromDraft(
      workspace.draft.screen.id,
      workspace.context,
      workspace.base,
      workspace.draft,
      { message, model: 'mcp', revision: 0, appliedSkills: [] },
    );
  }

  getContext(screenId: string) {
    return this.validator.getContext(screenId);
  }

  validateProposal(screenId: string, proposal: ValidateAgentDesignDto) {
    return this.proposals.validateProposal(screenId, proposal);
  }

  apply(screenId: string, userId: string, dto: ApplyAgentProposalDto) {
    return this.applier.apply(screenId, userId, dto);
  }

  validate(...args: Parameters<AgentProposalValidator['validate']>) {
    return this.validator.validate(...args);
  }
}
