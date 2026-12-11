import { Injectable, Optional } from '@nestjs/common';
import type { AccessTokenScope } from '../access-tokens.service';
import type { McpToolDescriptor } from '../mcp-protocol';
import type { McpProjectTool } from './project-tool.types';
import { ConfigProjectTools } from './config-project-tools';
import { ScreenEventProjectTools } from './screen-event-tools';
import { ScriptProjectTools } from './script-tools';

/**
 * Registry of all project-level (and direct screen-level) MCP tools outside
 * the designer-agent draft loop. Adding a new group in future tasks only
 * requires creating a tool group file and injecting it here.
 */
@Injectable()
export class McpProjectToolRegistry {
  private readonly byName = new Map<string, McpProjectTool>();

  constructor(
    @Optional() scriptTools?: ScriptProjectTools,
    @Optional() screenEventTools?: ScreenEventProjectTools,
    @Optional() configTools?: ConfigProjectTools,
  ) {
    for (const group of [scriptTools, screenEventTools, configTools]) {
      if (group) this.register(group.tools);
    }
  }

  register(tools: readonly McpProjectTool[]): void {
    for (const tool of tools) {
      if (this.byName.has(tool.name))
        throw new Error(`Duplicate MCP project tool: ${tool.name}`);
      this.byName.set(tool.name, tool);
    }
  }

  get(name: string): McpProjectTool | undefined {
    return this.byName.get(name);
  }

  has(name: string): boolean {
    return this.byName.has(name);
  }

  descriptors(scope: AccessTokenScope): McpToolDescriptor[] {
    const write = scope === 'WRITE';
    const result: McpToolDescriptor[] = [];
    for (const tool of this.byName.values()) {
      if (tool.scope === 'write' && !write) continue;
      result.push({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations:
          tool.annotations ??
          (tool.scope === 'read'
            ? { readOnlyHint: true }
            : { readOnlyHint: false, destructiveHint: false }),
      });
    }
    return result;
  }
}
