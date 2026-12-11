/** Tools the MCP server lists for a token scope (McpToolsService.descriptors). */

import { AGENT_TOOLS } from '../designer-agent/tools/agent-tools';
import { AccessTokenScope } from './access-tokens.service';
import { McpToolDescriptor } from './mcp-protocol';

/** Agent tools that need a screen the MCP client already knows (`list_screens` below takes a project). */
const HIDDEN_AGENT_TOOLS = new Set(['list_screens']);

const screenIdSchema = {
  type: 'string',
  format: 'uuid',
  description: 'Id màn hình (từ list_screens).',
};

export function mcpToolDescriptors(
  scope: AccessTokenScope,
  projectTools: readonly McpToolDescriptor[] = [],
): McpToolDescriptor[] {
  const write = scope === 'WRITE';
  const tools: McpToolDescriptor[] = [
    {
      name: 'list_projects',
      description: 'Các dự án bạn được truy cập, kèm quyền và số màn hình.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'list_screens',
      description: 'Các màn hình của một dự án.',
      inputSchema: {
        type: 'object',
        properties: {
          projectId: {
            type: 'string',
            format: 'uuid',
            description: 'Id dự án (từ list_projects).',
          },
        },
        required: ['projectId'],
      },
      annotations: { readOnlyHint: true },
    },
    ...projectTools,
  ];
  for (const tool of AGENT_TOOLS.values()) {
    if (HIDDEN_AGENT_TOOLS.has(tool.name)) continue;
    if (tool.kind === 'propose' && !write) continue;
    tools.push({
      name: tool.name,
      description:
        `${tool.kind === 'propose' ? '[lưu ngay; xóa tag chờ duyệt] ' : ''}${tool.description}\n` +
        `Đối số (cùng cấp với screenId): ${tool.args}`,
      inputSchema: {
        type: 'object',
        properties: { screenId: screenIdSchema },
        required: ['screenId'],
        additionalProperties: true,
      },
      annotations:
        tool.kind === 'read'
          ? { readOnlyHint: true }
          : { readOnlyHint: false, destructiveHint: false },
    });
  }
  if (write)
    tools.push(
      {
        name: 'preview_changes',
        description:
          'Kiểm tra bản nháp chờ duyệt của màn hình (thay đổi có xóa tag hoặc chưa lưu được): thao tác widget, thay đổi tag, cảnh báo và điểm lint.',
        inputSchema: {
          type: 'object',
          properties: { screenId: screenIdSchema },
          required: ['screenId'],
        },
        annotations: { readOnlyHint: true },
      },
      {
        name: 'apply_changes',
        description:
          'Lưu bản nháp chờ duyệt vào dự án. Chỉ gọi khi người dùng đã đồng ý với preview_changes (bản nháp có xóa tag).',
        inputSchema: {
          type: 'object',
          properties: { screenId: screenIdSchema },
          required: ['screenId'],
        },
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      {
        name: 'discard_changes',
        description: 'Bỏ bản nháp chờ duyệt của màn hình.',
        inputSchema: {
          type: 'object',
          properties: { screenId: screenIdSchema },
          required: ['screenId'],
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
    );
  return tools;
}
