import {
  BadRequestException,
  ConflictException,
  HttpException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ProjectChangeEvents } from '../../common/realtime/project-changes';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  DesignerAgentService,
  type AgentWorkspace,
} from '../designer-agent/designer-agent.service';
import type { ApplyAgentProposalDto } from '../designer-agent/dto/agent-design-operation.dto';
import type { AgentTool } from '../designer-agent/tools/agent-tools';
import { httpMessage, screenProject } from './mcp-access';
import { McpDraftStore } from './mcp-drafts';

/** Who applies a draft: an MCP client (its token) or the web editor. */
export type DraftApplier = { user: AuthUser; tokenId?: string };

const MCP_PROPOSAL_MESSAGE = 'Đề xuất từ MCP.';
const LINT_ISSUE_LIMIT = 50;

/** Tag deletions are not undoable in the editor, so they are reviewed first. */
function needsReview(workspace: AgentWorkspace) {
  return workspace.draft.tagOperations.some(
    (operation) => operation.type === 'DELETE_TAG',
  );
}

/**
 * Manages per-user screen drafts for designer-agent MCP tools: runs tools on a
 * workspace, auto-saves safe edits, and exposes preview/apply/discard for both
 * MCP calls and the web editor.
 */
export class McpDraftManager {
  private readonly drafts = new McpDraftStore<AgentWorkspace>();
  /** Changes a draft went through, so the web applies only what it reviewed. */
  private readonly revisions = new WeakMap<AgentWorkspace, number>();
  private lastRevision = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly agent: DesignerAgentService,
    private readonly events?: ProjectChangeEvents,
    private readonly audit?: AuditService,
  ) {}

  async pendingProposal(userId: string, screenId: string) {
    const workspace = this.drafts.get(userId, screenId);
    if (!workspace?.draft.hasChanges())
      return { proposal: null, draftRevision: null };
    return {
      proposal: await this.agent.reviewWorkspace(
        workspace,
        MCP_PROPOSAL_MESSAGE,
      ),
      draftRevision: this.revisions.get(workspace) ?? 0,
    };
  }

  async applyPending(user: AuthUser, screenId: string, draftRevision?: number) {
    const workspace = this.drafts.get(user.id, screenId);
    if (
      workspace &&
      draftRevision !== undefined &&
      (this.revisions.get(workspace) ?? 0) !== draftRevision
    )
      throw new ConflictException(
        'Bản nháp vừa thay đổi; hãy xem lại đề xuất trước khi áp dụng.',
      );
    const { saved } = await this.applyDraft(
      { user },
      screenId,
      await screenProject(this.prisma, screenId),
    );
    return saved;
  }

  async discardPending(userId: string, screenId: string) {
    return {
      discarded: this.discardDraft(
        userId,
        screenId,
        await screenProject(this.prisma, screenId),
      ),
    };
  }

  discardDraft(userId: string, screenId: string, projectId: string): boolean {
    const discarded = this.drafts.delete(userId, screenId);
    if (discarded) this.draftChanged(userId, screenId, projectId);
    return discarded;
  }

  async runAgentTool(
    caller: DraftApplier,
    screenId: string,
    projectId: string,
    tool: AgentTool,
    args: Record<string, unknown>,
  ) {
    const workspace = await this.workspace(caller.user.id, screenId);
    // The cache is meant for one request; tags may have changed since.
    workspace.tools.cache.clear();
    const { screenId: _screenId, ...toolArgs } = args;
    const result = await tool.run(toolArgs, workspace.tools);
    if (tool.kind === 'read') return result;
    this.revisions.set(workspace, ++this.lastRevision);
    if (workspace.draft.hasChanges() && !needsReview(workspace)) {
      try {
        const { summary } = await this.applyDraft(caller, screenId, projectId);
        return { result, saved: summary };
      } catch (error) {
        if (!(error instanceof HttpException)) throw error;
        this.draftChanged(caller.user.id, screenId, projectId);
        return {
          result,
          notSaved: httpMessage(error),
          draft: this.draftSummary(workspace),
        };
      }
    }
    this.draftChanged(caller.user.id, screenId, projectId);
    return { result, draft: this.draftSummary(workspace) };
  }

  async preview(user: AuthUser, screenId: string) {
    const workspace = this.drafts.get(user.id, screenId);
    if (!workspace?.draft.hasChanges())
      return { changes: false, message: 'Bản nháp chưa có thay đổi.' };
    const proposal = await this.agent.reviewWorkspace(
      workspace,
      MCP_PROPOSAL_MESSAGE,
    );
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { designVersion: true },
    });
    const names = new Map(
      proposal.normalizedProposal.design.widgets.map((widget) => [
        widget.id,
        { name: widget.name, widgetType: widget.type },
      ]),
    );
    for (const widget of workspace.base.widgets)
      if (widget.id && !names.has(widget.id))
        names.set(widget.id, { name: widget.name, widgetType: widget.type });
    return {
      changes: true,
      ...(screen && screen.designVersion !== proposal.baseVersion
        ? {
            notice:
              'Màn hình đã được lưu bởi người khác từ lúc mở bản nháp; khi áp dụng, thay đổi được ghép vào bản mới nhất.',
          }
        : {}),
      operations: proposal.operations.map((operation) => {
        const widgetId = operation.widgetId ?? operation.widget?.id;
        return {
          type: operation.type,
          ...(widgetId ? { widgetId, ...names.get(widgetId) } : {}),
          ...(operation.screen ? { screen: operation.screen } : {}),
        };
      }),
      tagOperations: (proposal.tagOperations ?? []).map((operation) => ({
        type: operation.type,
        tagId: operation.tagId,
        ...(operation.type === 'CREATE_TAG'
          ? { tag: operation.tag }
          : operation.type === 'UPDATE_TAG'
            ? { name: operation.name, patch: operation.patch }
            : { name: operation.name }),
      })),
      ...(proposal.screenOperations?.length
        ? { newScreens: proposal.screenOperations.map((item) => item.name) }
        : {}),
      ...(proposal.glossaryOperations?.length
        ? {
            glossary: proposal.glossaryOperations.map((item) => ({
              key: item.key,
              isNew: item.isNew,
              texts: item.texts,
            })),
          }
        : {}),
      warnings: proposal.warnings,
      lint: proposal.lint && {
        score: proposal.lint.score,
        counts: proposal.lint.counts,
        issues: proposal.lint.issues.slice(0, LINT_ISSUE_LIMIT),
      },
    };
  }

  async applyDraft(caller: DraftApplier, screenId: string, projectId: string) {
    const workspace = this.drafts.get(caller.user.id, screenId);
    if (!workspace?.draft.hasChanges())
      throw new BadRequestException('Bản nháp chưa có thay đổi để áp dụng.');
    const proposal = await this.agent.reviewWorkspace(
      workspace,
      MCP_PROPOSAL_MESSAGE,
    );
    const tagOperations = proposal.tagOperations ?? [];
    const screenOperations = proposal.screenOperations ?? [];
    const glossaryOperations = proposal.glossaryOperations ?? [];
    const saved = await this.agent.apply(screenId, caller.user.id, {
      baseVersion: proposal.baseVersion,
      operations: proposal.operations,
      tagOperations,
      screenOperations,
      glossaryOperations,
    } as ApplyAgentProposalDto);
    this.drafts.delete(caller.user.id, screenId);
    this.draftChanged(caller.user.id, screenId, projectId);
    if (tagOperations.length) this.events?.emit({ projectId, scope: 'tags' });
    if (screenOperations.length)
      this.events?.emit({ projectId, scope: 'screens' });
    if (glossaryOperations.length)
      this.events?.emit({ projectId, scope: 'localization' });
    this.events?.emit({ projectId, scope: 'design', screenId });
    this.audit?.log({
      action: 'mcp.apply',
      projectId,
      userId: caller.user.id,
      actor: caller.user.username,
      target: screenId,
      detail: {
        operations: proposal.operations.length,
        tagOperations: tagOperations.length,
        ...(caller.tokenId ? { tokenId: caller.tokenId } : { source: 'web' }),
      },
    });
    const tagChanges = (saved as { tagChanges?: unknown }).tagChanges;
    return {
      saved,
      summary: {
        applied: true,
        operations: proposal.operations.length,
        ...(tagChanges ? { tagChanges } : {}),
        warnings: proposal.warnings,
      },
    };
  }

  private draftChanged(userId: string, screenId: string, projectId: string) {
    this.events?.emit({ projectId, scope: 'agent-drafts', screenId, userId });
  }

  private async workspace(userId: string, screenId: string) {
    const kept = this.drafts.get(userId, screenId);
    if (kept && kept.draft.hasChanges()) return kept;
    if (kept) {
      const screen = await this.prisma.screen.findUnique({
        where: { id: screenId },
        select: { designVersion: true },
      });
      if (screen?.designVersion === kept.context.screen.designVersion)
        return kept;
    }
    const created = await this.agent.createWorkspace(screenId);
    this.drafts.set(userId, screenId, created);
    return created;
  }

  private draftSummary(workspace: AgentWorkspace) {
    const base = new Map(
      workspace.base.widgets.map((widget) => [
        widget.id,
        JSON.stringify(widget),
      ]),
    );
    const current = new Set(workspace.draft.widgets.map((widget) => widget.id));
    let added = 0;
    let updated = 0;
    for (const widget of workspace.draft.widgets) {
      const before = base.get(widget.id);
      if (before === undefined) added += 1;
      else if (before !== JSON.stringify(widget)) updated += 1;
    }
    const removed = [...base.keys()].filter((id) => !current.has(id)).length;
    return {
      widgets: { added, updated, removed },
      tagOperations: workspace.draft.tagOperations.length,
      ...(workspace.draft.screenOperations.length
        ? {
            newScreens: workspace.draft.screenOperations.map(
              (item) => item.name,
            ),
          }
        : {}),
      hint: needsReview(workspace)
        ? 'Chưa lưu: bản nháp xóa tag nên cần người dùng duyệt (preview_changes rồi apply_changes, hoặc duyệt trên web).'
        : 'Chưa lưu: sửa lại bằng công cụ khác rồi thử lại, hoặc discard_changes.',
    };
  }
}
