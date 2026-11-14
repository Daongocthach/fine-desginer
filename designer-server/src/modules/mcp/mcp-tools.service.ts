import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { Role } from '../../common/enums/role.enum';
import {
  effectiveProjectPermission,
  memberPermissionAllows,
} from '../../common/guards/project-access.guard';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ProjectChangeEvents } from '../../common/realtime/project-changes';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  DesignerAgentService,
  type AgentWorkspace,
} from '../designer-agent/designer-agent.service';
import type { ApplyAgentProposalDto } from '../designer-agent/dto/agent-design-operation.dto';
import {
  AGENT_TOOLS,
  type AgentTool,
} from '../designer-agent/tools/agent-tools';
import type { AccessTokenScope } from './access-tokens.service';
import { McpDraftStore } from './mcp-drafts';
import {
  JSONRPC_ERRORS,
  McpProtocolError,
  type McpServer,
  type McpToolDescriptor,
  type McpToolResult,
} from './mcp-protocol';
import { mcpToolDescriptors } from './mcp-tool-descriptors';

export interface McpCaller {
  user: AuthUser;
  scope: AccessTokenScope;
  tokenId: string;
}

/** Who applies a draft: an MCP client (its token) or the web editor. */
type DraftApplier = { user: AuthUser; tokenId?: string };

const MCP_PROPOSAL_MESSAGE = 'Đề xuất từ MCP.';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINT_ISSUE_LIMIT = 50;

export const MCP_SERVER_INFO = { name: 'fine-design', version: '0.1.0' };

export const MCP_INSTRUCTIONS = `FineDesign (Web SCADA/HMI). Công cụ thiết kế màn hình, gắn tag và tạo biến của dự án.
Quy trình:
1. list_projects → list_screens(projectId) để lấy screenId.
2. Công cụ đọc (get_screen_summary, read_widgets, search_tags, match_tags, browse_datasource, lint_screen...) cần screenId.
3. Công cụ sửa (add_widgets, bind_tags, auto_bind, add_equipment, create_tags...) LƯU NGAY vào dự án; người dùng thấy thay đổi trực tiếp trên màn hình đang mở và hoàn tác bằng Ctrl+Z. Kết quả có "saved" khi đã lưu.
4. Ngoại lệ: thay đổi có XÓA TAG chỉ nằm trong bản nháp ("draft") chờ người dùng duyệt: preview_changes để trình bày, apply_changes khi người dùng đồng ý, discard_changes để bỏ. Nếu lưu lỗi, kết quả có "notSaved"; sửa lại bằng công cụ khác hoặc discard_changes.
Không có công cụ ghi giá trị PLC, publish hay xóa màn hình.`;

/** Tag deletions are not undoable in the editor, so they are reviewed first. */
function needsReview(workspace: AgentWorkspace) {
  return workspace.draft.tagOperations.some(
    (operation) => operation.type === 'DELETE_TAG',
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): McpToolResult {
  return {
    content: [
      {
        type: 'text',
        text:
          typeof value === 'string' ? value : JSON.stringify(value, null, 2),
      },
    ],
  };
}

function toolError(message: string): McpToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}

function httpMessage(error: HttpException) {
  const response = error.getResponse();
  const message =
    isObject(response) && 'message' in response
      ? response.message
      : error.message;
  return Array.isArray(message) ? message.join('; ') : String(message);
}

function uuidArg(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== 'string' || !UUID_PATTERN.test(value))
    throw new BadRequestException(`"${key}" phải là UUID.`);
  return value;
}

/**
 * MCP tools of one caller: the design agent tools (on a per-user draft of
 * the screen) plus navigation and preview/apply/discard of the draft.
 */
@Injectable()
export class McpToolsService {
  private readonly logger = new Logger(McpToolsService.name);
  private readonly drafts = new McpDraftStore<AgentWorkspace>();
  /** Changes a draft went through, so the web applies only what it reviewed. */
  private readonly revisions = new WeakMap<AgentWorkspace, number>();
  private lastRevision = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly agent: DesignerAgentService,
    @Optional() private readonly events?: ProjectChangeEvents,
    @Optional() private readonly audit?: AuditService,
  ) {}

  server(caller: McpCaller): McpServer {
    return {
      info: MCP_SERVER_INFO,
      instructions: MCP_INSTRUCTIONS,
      listTools: () => this.descriptors(caller.scope),
      callTool: (name, args) => this.call(caller, name, args),
    };
  }

  descriptors(scope: AccessTokenScope): McpToolDescriptor[] {
    return mcpToolDescriptors(scope);
  }

  async call(
    caller: McpCaller,
    name: string,
    args: Record<string, unknown>,
  ): Promise<McpToolResult> {
    if (!this.descriptors(caller.scope).some((tool) => tool.name === name))
      throw new McpProtocolError(
        JSONRPC_ERRORS.INVALID_PARAMS,
        AGENT_TOOLS.has(name) ||
          ['preview_changes', 'apply_changes', 'discard_changes'].includes(name)
          ? `Tool "${name}" requires a WRITE access token`
          : `Unknown tool: ${name}`,
      );
    try {
      return text(await this.run(caller, name, args));
    } catch (error) {
      if (error instanceof HttpException) return toolError(httpMessage(error));
      this.logger.error(
        `MCP tool ${name} failed`,
        error instanceof Error ? error.stack : String(error),
      );
      return toolError('Lỗi máy chủ khi chạy công cụ.');
    }
  }

  private async run(
    caller: McpCaller,
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    if (name === 'list_projects') return this.listProjects(caller.user);
    if (name === 'list_screens') {
      const projectId = uuidArg(args, 'projectId');
      await this.requireProject(caller.user, projectId, ProjectPermission.VIEW);
      return this.prisma.screen.findMany({
        where: { projectId },
        select: {
          id: true,
          name: true,
          description: true,
          type: true,
          width: true,
          height: true,
          isStartup: true,
          designVersion: true,
          updatedAt: true,
        },
        orderBy: { name: 'asc' },
      });
    }

    const screenId = uuidArg(args, 'screenId');
    const agentTool = AGENT_TOOLS.get(name);
    const required =
      agentTool?.kind === 'read'
        ? ProjectPermission.VIEW
        : ProjectPermission.EDIT;
    const projectId = await this.screenProject(screenId);
    await this.requireProject(caller.user, projectId, required);

    if (name === 'discard_changes')
      return {
        discarded: this.discardDraft(caller.user.id, screenId, projectId),
      };
    if (name === 'preview_changes') return this.preview(caller.user, screenId);
    if (name === 'apply_changes')
      return (await this.applyDraft(caller, screenId, projectId)).summary;
    return this.runAgentTool(
      caller,
      screenId,
      projectId,
      agentTool!,
      args,
    );
  }

  /**
   * The user's pending MCP draft of the screen as a proposal (the shape the
   * web's proposal dialog shows), or null when it has no changes.
   * `draftRevision` is passed back to `applyPending`.
   */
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

  /**
   * Applies the user's pending draft from the web editor and returns the
   * saved screen (like the agent's apply route). With a revision, a draft
   * the MCP client changed since it was reviewed is refused.
   */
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
      await this.screenProject(screenId),
    );
    return saved;
  }

  /** Drops the user's draft of the screen from the web editor. */
  async discardPending(userId: string, screenId: string) {
    return {
      discarded: this.discardDraft(
        userId,
        screenId,
        await this.screenProject(screenId),
      ),
    };
  }

  /** Drops the user's draft of the screen; false when there was none. */
  private discardDraft(userId: string, screenId: string, projectId: string) {
    const discarded = this.drafts.delete(userId, screenId);
    if (discarded) this.draftChanged(userId, screenId, projectId);
    return discarded;
  }

  /** Tells the user's open editors of the project that a draft changed. */
  private draftChanged(userId: string, screenId: string, projectId: string) {
    this.events?.emit({ projectId, scope: 'agent-drafts', screenId, userId });
  }

  private async listProjects(user: AuthUser) {
    const projects = await this.prisma.project.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : { members: { some: { userId: user.id } } },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        screenWidth: true,
        screenHeight: true,
        updatedAt: true,
        members: {
          where: { userId: user.id },
          select: { permission: true },
        },
        _count: { select: { screens: true, tags: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return projects.map(({ members, _count, ...project }) => ({
      ...project,
      permission:
        user.role === Role.ADMIN
          ? ProjectPermission.ADMIN
          : (effectiveProjectPermission(user, members[0]?.permission) ?? null),
      screenCount: _count.screens,
      tagCount: _count.tags,
    }));
  }

  /**
   * Runs a design tool on the caller's draft and stores the result at once,
   * so open editors show it live (undoable there). Only drafts that delete
   * tags wait for review (`apply_changes` or the web editor).
   */
  private async runAgentTool(
    caller: McpCaller,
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

  /**
   * The caller's draft of the screen. An unchanged draft is rebuilt when the
   * stored design moved on, so reads see what other editors saved.
   */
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

  private async preview(user: AuthUser, screenId: string) {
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

  private async applyDraft(
    caller: DraftApplier,
    screenId: string,
    projectId: string,
  ) {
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

  private async screenProject(screenId: string) {
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { projectId: true },
    });
    if (!screen) throw new NotFoundException('Không tìm thấy màn hình.');
    return screen.projectId;
  }

  /** Same rule as ProjectAccessGuard, for ids that arrive in tool arguments. */
  private async requireProject(
    user: AuthUser,
    projectId: string,
    required: ProjectPermission,
  ) {
    if (user.role === Role.ADMIN) {
      const exists = await this.prisma.project.count({
        where: { id: projectId },
      });
      if (!exists) throw new NotFoundException('Không tìm thấy dự án.');
      return;
    }
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
      select: { permission: true },
    });
    if (!membership) throw new NotFoundException('Không tìm thấy dự án.');
    if (!memberPermissionAllows(user, membership.permission, required))
      throw new ForbiddenException(
        required === ProjectPermission.VIEW
          ? 'Không có quyền xem dự án.'
          : 'Cần quyền sửa (EDIT) dự án.',
      );
  }
}
