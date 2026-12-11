import type { ProjectPermission } from '../../../common/enums/project-permission.enum';
import type { AuthUser } from '../../../common/interfaces/auth-user.interface';
import type { ProjectChangeScope } from '../../../common/realtime/project-changes';
import type { McpToolDescriptor } from '../mcp-protocol';

export type McpProjectToolScope = 'read' | 'write';

/**
 * How `McpToolsService` resolves the target resource and checks project access
 * before invoking `tool.run(ctx, args)`:
 * - `'project'` (default): requires UUID `args.projectId`.
 * - `'screen'`: requires UUID `args.screenId` and resolves its `projectId`.
 * - `'none'`: no project or screen id required (e.g. static guides).
 */
export type McpProjectToolTarget = 'project' | 'screen' | 'none';

export interface McpProjectToolContext {
  user: AuthUser;
  tokenId: string;
  projectId: string;
  screenId?: string;
}

export interface McpProjectTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  scope: McpProjectToolScope;
  permission: ProjectPermission;
  target?: McpProjectToolTarget;
  annotations?: McpToolDescriptor['annotations'];
  /** Realtime change scopes emitted after a successful write tool call. */
  changeScopes?: readonly ProjectChangeScope[];
  run(
    ctx: McpProjectToolContext,
    args: Record<string, unknown>,
  ): Promise<unknown> | unknown;
}

export interface McpProjectToolGroup {
  readonly tools: readonly McpProjectTool[];
}

export const projectIdSchema = {
  type: 'string',
  format: 'uuid',
  description: 'Id dự án (từ list_projects).',
};

export const screenIdSchema = {
  type: 'string',
  format: 'uuid',
  description: 'Id màn hình (từ list_screens).',
};
