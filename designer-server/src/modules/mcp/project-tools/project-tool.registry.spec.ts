import { BadRequestException } from '@nestjs/common';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import type { PrismaService } from '../../../database/prisma.service';
import type { DesignerAgentService } from '../../designer-agent/designer-agent.service';
import { McpProtocolError } from '../mcp-protocol';
import { McpToolsService, type McpCaller } from '../mcp-tools.service';
import { McpProjectToolRegistry } from './project-tool.registry';
import type { McpProjectTool } from './project-tool.types';

const projectId = '10000000-0000-4000-8000-000000000001';
const screenId = '20000000-0000-4000-8000-000000000001';

function caller(scope: 'READ' | 'WRITE', role = 'ENGINEER'): McpCaller {
  return {
    user: {
      id: 'user-1',
      username: 'engineer',
      role,
      permissions: ['designer.access'],
      sessionId: 'pat:tok-1',
    },
    scope,
    tokenId: 'tok-1',
  };
}

function makeRegistry(tools: McpProjectTool[]) {
  const registry = new McpProjectToolRegistry();
  registry.register(tools);
  return registry;
}

describe('McpProjectToolRegistry & McpToolsService integration', () => {
  it('filters descriptors by token scope and rejects duplicate names', () => {
    const readTool: McpProjectTool = {
      name: 'demo_read',
      description: 'Read demo',
      inputSchema: { type: 'object', properties: {} },
      scope: 'read',
      permission: ProjectPermission.VIEW,
      run: () => ({ ok: true }),
    };
    const writeTool: McpProjectTool = {
      name: 'demo_write',
      description: 'Write demo',
      inputSchema: { type: 'object', properties: {} },
      scope: 'write',
      permission: ProjectPermission.EDIT,
      run: () => ({ ok: true }),
    };
    const registry = makeRegistry([readTool, writeTool]);
    expect(registry.descriptors('READ').map((t) => t.name)).toEqual([
      'demo_read',
    ]);
    expect(registry.descriptors('WRITE').map((t) => t.name)).toEqual([
      'demo_read',
      'demo_write',
    ]);
    expect(() => registry.register([readTool])).toThrow(/Duplicate/);
  });

  it('enforces token scope, project permission, realtime events and audit log', async () => {
    const runRead = jest.fn().mockResolvedValue({ items: [1, 2] });
    const runWrite = jest.fn().mockResolvedValue({
      id: 'asset-1',
      name: 'main.js',
      revision: 2,
      source: 'SECRET_BIG_BODY',
    });
    const runGuide = jest.fn().mockReturnValue('GUIDE_TEXT');
    const registry = makeRegistry([
      {
        name: 'demo_read',
        description: 'Read',
        inputSchema: { type: 'object', properties: {} },
        scope: 'read',
        permission: ProjectPermission.VIEW,
        run: runRead,
      },
      {
        name: 'demo_write',
        description: 'Write',
        inputSchema: { type: 'object', properties: {} },
        scope: 'write',
        permission: ProjectPermission.EDIT,
        changeScopes: ['code'],
        run: runWrite,
      },
      {
        name: 'demo_guide',
        description: 'Guide',
        inputSchema: { type: 'object', properties: {} },
        scope: 'read',
        permission: ProjectPermission.VIEW,
        target: 'none',
        run: runGuide,
      },
    ]);

    const prisma = {
      project: { count: jest.fn().mockResolvedValue(1) },
      projectMember: {
        findUnique: jest.fn().mockResolvedValue({ permission: 'EDIT' }),
      },
      screen: {
        findUnique: jest.fn().mockResolvedValue({ projectId }),
      },
    };
    const events = { emit: jest.fn() };
    const audit = { log: jest.fn() };
    const service = new McpToolsService(
      prisma as unknown as PrismaService,
      {} as unknown as DesignerAgentService,
      events as never,
      audit as never,
      registry,
    );

    // READ token cannot call write project tools.
    await expect(
      service.call(caller('READ'), 'demo_write', { projectId }),
    ).rejects.toThrow(/WRITE access token/);
    await expect(
      service.call(caller('READ'), 'demo_write', { projectId }),
    ).rejects.toBeInstanceOf(McpProtocolError);

    // target: 'none' works without projectId.
    const guide = await service.call(caller('READ'), 'demo_guide', {});
    expect(guide).toEqual({ content: [{ type: 'text', text: 'GUIDE_TEXT' }] });

    // VIEW member cannot run EDIT write tool even with WRITE token.
    prisma.projectMember.findUnique.mockResolvedValueOnce({
      permission: 'VIEW',
    });
    const denied = await service.call(caller('WRITE'), 'demo_write', {
      projectId,
    });
    expect(denied).toMatchObject({
      isError: true,
      content: [{ text: 'Cần quyền sửa (EDIT) dự án.' }],
    });
    expect(runWrite).not.toHaveBeenCalled();

    // EDIT member succeeds, emits realtime event and logs audit without source.
    const ok = await service.call(caller('WRITE'), 'demo_write', { projectId });
    expect(ok.isError).toBeUndefined();
    expect(runWrite).toHaveBeenCalledWith(
      expect.objectContaining({ projectId, tokenId: 'tok-1' }),
      { projectId },
    );
    expect(events.emit).toHaveBeenCalledWith({ projectId, scope: 'code' });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'mcp.demo_write',
        projectId,
        target: 'asset-1',
        detail: expect.objectContaining({
          tool: 'demo_write',
          tokenId: 'tok-1',
          name: 'main.js',
          revision: 2,
        }),
      }),
    );
    const detail = audit.log.mock.calls[0][0].detail as Record<string, unknown>;
    expect(detail).not.toHaveProperty('source');
  });

  it('resolves screenId to projectId for screen-targeted project tools and converts HttpException', async () => {
    const runScreen = jest
      .fn()
      .mockRejectedValueOnce(new BadRequestException('Sai đối số'))
      .mockResolvedValueOnce({ screenId, event: 'SCREEN_OPEN' });
    const registry = makeRegistry([
      {
        name: 'demo_screen_write',
        description: 'Screen write',
        inputSchema: { type: 'object', properties: {} },
        scope: 'write',
        permission: ProjectPermission.EDIT,
        target: 'screen',
        changeScopes: ['screens'],
        run: runScreen,
      },
    ]);
    const prisma = {
      projectMember: {
        findUnique: jest.fn().mockResolvedValue({ permission: 'EDIT' }),
      },
      screen: { findUnique: jest.fn().mockResolvedValue({ projectId }) },
    };
    const events = { emit: jest.fn() };
    const audit = { log: jest.fn() };
    const service = new McpToolsService(
      prisma as unknown as PrismaService,
      {} as unknown as DesignerAgentService,
      events as never,
      audit as never,
      registry,
    );

    const err = await service.call(caller('WRITE'), 'demo_screen_write', {
      screenId,
    });
    expect(err).toEqual({
      content: [{ type: 'text', text: 'Sai đối số' }],
      isError: true,
    });
    expect(events.emit).not.toHaveBeenCalled();

    const ok = await service.call(caller('WRITE'), 'demo_screen_write', {
      screenId,
    });
    expect(ok.isError).toBeUndefined();
    expect(events.emit).toHaveBeenCalledWith({
      projectId,
      scope: 'screens',
      screenId,
    });
  });
});
