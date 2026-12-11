import { HttpException, Injectable, Logger, Optional } from '@nestjs/common';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ProjectChangeEvents } from '../../common/realtime/project-changes';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DesignerAgentService } from '../designer-agent/designer-agent.service';
import { AGENT_TOOLS } from '../designer-agent/tools/agent-tools';
import type { AccessTokenScope } from './access-tokens.service';
import {
  httpMessage,
  isObject,
  listProjects,
  listScreens,
  requireProject,
  screenProject,
  text,
  toolError,
  uuidArg,
} from './mcp-access';
import { McpDraftManager } from './mcp-draft-manager';
import {
  JSONRPC_ERRORS,
  McpProtocolError,
  type McpServer,
  type McpToolDescriptor,
  type McpToolResult,
} from './mcp-protocol';
import { mcpToolDescriptors } from './mcp-tool-descriptors';
import { McpProjectToolRegistry, type McpProjectTool } from './project-tools';

export interface McpCaller {
  user: AuthUser;
  scope: AccessTokenScope;
  tokenId: string;
}

export const MCP_SERVER_INFO = { name: 'fine-design', version: '0.1.0' };

export const MCP_INSTRUCTIONS = `FineDesign (Web SCADA/HMI). Công cụ làm việc với dự án SCADA/HMI: màn hình, widget, tag/biến, script/HTML asset và sự kiện màn hình.
Quy trình:
1. list_projects để lấy projectId; list_screens(projectId) để lấy screenId.
2. Nhóm công cụ cấp dự án (nhận projectId, lưu trực tiếp):
   - Script & HTML asset: get_script_guide (đọc API ctx.* trước khi viết code), list_scripts, read_script, write_script, edit_script, delete_script.
   - Startup script (chạy trên server khi dự án chạy): get_startup_script, set_startup_script, run_startup_script.
   - Tổng quan & cấu hình (bắt đầu bằng get_project_summary): datasource (secret luôn che "***"), biến nội bộ, alarm & lịch sử tag, cài đặt dự án/cổng runtime/màn hình khởi động, nhóm & thứ tự màn hình, ngôn ngữ/glossary, kết nối DB ngoài (query_database chỉ SELECT), tìm/thay tag dùng chung, bảng dữ liệu runtime. Xóa không force: tài nguyên đang được dùng sẽ bị từ chối kèm nơi dùng.
3. Nhóm công cụ sự kiện màn hình (nhận screenId, lưu trực tiếp): get_screen_events, set_screen_events.
4. Nhóm công cụ thiết kế màn hình (nhận screenId):
   - Đọc: get_screen_summary, read_widgets, search_tags, match_tags, browse_datasource, lint_screen...
   - Sửa (add_widgets, bind_tags, auto_bind, add_equipment, create_tags...): LƯU NGAY vào dự án; người dùng thấy thay đổi trực tiếp trên màn hình đang mở và hoàn tác bằng Ctrl+Z. Kết quả có "saved" khi đã lưu.
   - Ngoại lệ: thay đổi có XÓA TAG chỉ nằm trong bản nháp ("draft") chờ người dùng duyệt: preview_changes để trình bày, apply_changes khi người dùng đồng ý, discard_changes để bỏ. Nếu lưu lỗi, kết quả có "notSaved"; sửa lại bằng công cụ khác hoặc discard_changes.
Sự kiện widget (click, timer, RUN_SCRIPT, WRITE_TAG...): set_widget_actions (nhận screenId).\nKhông có công cụ ghi giá trị PLC, publish, xóa màn hình hay xóa bảng runtime.`;

const DRAFT_TOOLS = new Set([
  'preview_changes',
  'apply_changes',
  'discard_changes',
]);

const AUDIT_META_KEYS = [
  'name',
  'kind',
  'revision',
  'event',
  'scriptId',
  'function',
  'editsApplied',
  'deleted',
] as const;

function projectToolAuditDetail(
  toolName: string,
  tokenId: string,
  result: unknown,
): Record<string, unknown> {
  const detail: Record<string, unknown> = { tool: toolName, tokenId };
  if (isObject(result)) {
    for (const key of AUDIT_META_KEYS) {
      if (result[key] !== undefined) detail[key] = result[key];
    }
  }
  return detail;
}

/**
 * MCP tools of one caller: project-level tools (scripts, startup, screen events),
 * navigation, and the design-agent tools with per-user draft management.
 */
@Injectable()
export class McpToolsService {
  private readonly logger = new Logger(McpToolsService.name);
  private readonly drafts: McpDraftManager;

  constructor(
    private readonly prisma: PrismaService,
    private readonly agent: DesignerAgentService,
    @Optional() private readonly events?: ProjectChangeEvents,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly projectTools?: McpProjectToolRegistry,
  ) {
    this.drafts = new McpDraftManager(prisma, agent, events, audit);
  }

  server(caller: McpCaller): McpServer {
    return {
      info: MCP_SERVER_INFO,
      instructions: MCP_INSTRUCTIONS,
      listTools: () => this.descriptors(caller.scope),
      callTool: (name, args) => this.call(caller, name, args),
    };
  }

  descriptors(scope: AccessTokenScope): McpToolDescriptor[] {
    return mcpToolDescriptors(scope, this.projectTools?.descriptors(scope));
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
          DRAFT_TOOLS.has(name) ||
          this.projectTools?.has(name)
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

  pendingProposal(userId: string, screenId: string) {
    return this.drafts.pendingProposal(userId, screenId);
  }

  applyPending(user: AuthUser, screenId: string, draftRevision?: number) {
    return this.drafts.applyPending(user, screenId, draftRevision);
  }

  discardPending(userId: string, screenId: string) {
    return this.drafts.discardPending(userId, screenId);
  }

  private async run(
    caller: McpCaller,
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    if (name === 'list_projects') return listProjects(this.prisma, caller.user);
    if (name === 'list_screens') {
      const projectId = uuidArg(args, 'projectId');
      await requireProject(
        this.prisma,
        caller.user,
        projectId,
        ProjectPermission.VIEW,
      );
      return listScreens(this.prisma, projectId);
    }

    const projectTool = this.projectTools?.get(name);
    if (projectTool) return this.runProjectTool(caller, projectTool, args);

    const screenId = uuidArg(args, 'screenId');
    const agentTool = AGENT_TOOLS.get(name);
    const required =
      agentTool?.kind === 'read'
        ? ProjectPermission.VIEW
        : ProjectPermission.EDIT;
    const projectId = await screenProject(this.prisma, screenId);
    await requireProject(this.prisma, caller.user, projectId, required);

    if (name === 'discard_changes')
      return {
        discarded: this.drafts.discardDraft(
          caller.user.id,
          screenId,
          projectId,
        ),
      };
    if (name === 'preview_changes')
      return this.drafts.preview(caller.user, screenId);
    if (name === 'apply_changes')
      return (await this.drafts.applyDraft(caller, screenId, projectId))
        .summary;
    return this.drafts.runAgentTool(
      caller,
      screenId,
      projectId,
      agentTool!,
      args,
    );
  }

  private async runProjectTool(
    caller: McpCaller,
    tool: McpProjectTool,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const target = tool.target ?? 'project';
    let projectId = '';
    let screenId: string | undefined;
    if (target === 'project') {
      projectId = uuidArg(args, 'projectId');
      await requireProject(
        this.prisma,
        caller.user,
        projectId,
        tool.permission,
      );
    } else if (target === 'screen') {
      screenId = uuidArg(args, 'screenId');
      projectId = await screenProject(this.prisma, screenId);
      await requireProject(
        this.prisma,
        caller.user,
        projectId,
        tool.permission,
      );
    }

    const result = await tool.run(
      {
        user: caller.user,
        tokenId: caller.tokenId,
        projectId,
        ...(screenId ? { screenId } : {}),
      },
      args,
    );

    if (tool.scope === 'write' && projectId) {
      for (const scope of tool.changeScopes ?? []) {
        this.events?.emit({
          projectId,
          scope,
          ...(screenId ? { screenId } : {}),
        });
      }
      const auditTarget =
        (isObject(result) && typeof result.id === 'string'
          ? result.id
          : undefined) ??
        screenId ??
        projectId;
      this.audit?.log({
        action: `mcp.${tool.name}`,
        projectId,
        userId: caller.user.id,
        actor: caller.user.username,
        target: auditTarget,
        detail: projectToolAuditDetail(tool.name, caller.tokenId, result),
      });
    }
    return result;
  }
}
