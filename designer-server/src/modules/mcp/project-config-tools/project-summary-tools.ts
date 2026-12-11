import { NotFoundException } from '@nestjs/common';
import { parseScriptExports } from '../../../hmi-core';
import { INTERNAL_TYPE } from '../../datasources/internal/internal-variable';
import type { ConfigTool } from './config-tool.types';
import { PROJECT_ID_SCHEMA } from './config-tool.utils';

export const PROJECT_SUMMARY_TOOLS: ConfigTool[] = [
  {
    name: 'get_project_summary',
    scope: 'read',
    description:
      'Ảnh tổng quan toàn bộ dự án để bắt đầu làm việc: tên, cài đặt chính, màn hình theo nhóm, startup screen/script, datasource kèm số tag, số biến nội bộ, danh sách script và hàm export, ngôn ngữ, số alarm và số tag lưu lịch sử.',
    inputSchema: {
      type: 'object',
      properties: { projectId: PROJECT_ID_SCHEMA },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, _args, deps) {
      const project = await deps.prisma.project.findUnique({
        where: { id: ctx.projectId },
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          status: true,
          screenWidth: true,
          screenHeight: true,
          screenTheme: true,
          screenBackground: true,
          runtimeSimulation: true,
          runtimePort: true,
          publishedAt: true,
          archivedAt: true,
          startupScriptId: true,
          startupFunction: true,
        },
      });
      if (!project) {
        throw new NotFoundException('Không tìm thấy dự án.');
      }

      const [
        screenGroups,
        screens,
        datasources,
        codeAssets,
        languages,
        glossaryTermCount,
        alarmCount,
        enabledAlarmCount,
        historizedTagCount,
        databaseConnectionCount,
      ] = await Promise.all([
        deps.prisma.screenGroup.findMany({
          where: { projectId: ctx.projectId },
          select: { id: true, name: true, parentId: true, sortOrder: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
        deps.prisma.screen.findMany({
          where: { projectId: ctx.projectId },
          select: {
            id: true,
            name: true,
            type: true,
            isStartup: true,
            groupId: true,
            sortOrder: true,
          },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
        deps.prisma.datasource.findMany({
          where: { projectId: ctx.projectId },
          select: {
            id: true,
            name: true,
            type: true,
            status: true,
            _count: { select: { tags: true } },
          },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
        deps.prisma.projectCodeAsset.findMany({
          where: { projectId: ctx.projectId },
          select: { id: true, name: true, kind: true, source: true },
          orderBy: { name: 'asc' },
        }),
        deps.prisma.projectLanguage.findMany({
          where: { projectId: ctx.projectId },
          select: { locale: true, displayName: true, isDefault: true },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        }),
        deps.prisma.projectGlossaryTerm.count({
          where: { projectId: ctx.projectId },
        }),
        deps.prisma.tagAlarm.count({ where: { projectId: ctx.projectId } }),
        deps.prisma.tagAlarm.count({
          where: { projectId: ctx.projectId, enabled: true },
        }),
        deps.prisma.tag.count({
          where: { projectId: ctx.projectId, historyEnabled: true },
        }),
        deps.prisma.projectDatabaseConnection.count({
          where: { projectId: ctx.projectId },
        }),
      ]);

      const screensByGroupId = new Map<
        string | null,
        Array<{ id: string; name: string; type: string; isStartup: boolean }>
      >();
      for (const screen of screens) {
        const key = screen.groupId ?? null;
        const list = screensByGroupId.get(key) ?? [];
        list.push({
          id: screen.id,
          name: screen.name,
          type: screen.type,
          isStartup: screen.isStartup,
        });
        screensByGroupId.set(key, list);
      }

      const startup = screens.find((s) => s.isStartup) ?? null;
      const scripts = codeAssets
        .filter((asset) => asset.kind === 'SCRIPT')
        .map((asset) => ({
          id: asset.id,
          name: asset.name,
          functions: parseScriptExports(asset.source).functions.map(
            (fn) => fn.name,
          ),
        }));
      const startupScriptAsset = project.startupScriptId
        ? (scripts.find((s) => s.id === project.startupScriptId) ?? null)
        : null;

      let variableCount = 0;
      const nonInternalDatasources = [];
      let externalTagCount = 0;
      for (const ds of datasources) {
        if (ds.type.toUpperCase() === INTERNAL_TYPE) {
          variableCount += ds._count.tags;
        } else {
          externalTagCount += ds._count.tags;
          nonInternalDatasources.push({
            id: ds.id,
            name: ds.name,
            type: ds.type,
            status: ds.status,
            tagCount: ds._count.tags,
          });
        }
      }

      const ungroupedScreens = screensByGroupId.get(null) ?? [];
      return {
        id: project.id,
        code: project.code,
        name: project.name,
        description: project.description,
        settings: {
          status: project.status,
          screenWidth: project.screenWidth,
          screenHeight: project.screenHeight,
          screenTheme: project.screenTheme,
          screenBackground: project.screenBackground,
          runtimeSimulation: project.runtimeSimulation,
          runtimePort: project.runtimePort,
          publishedAt: project.publishedAt,
          archivedAt: project.archivedAt,
        },
        startupScreen: startup ? { id: startup.id, name: startup.name } : null,
        startupScript:
          project.startupScriptId && project.startupFunction
            ? {
                scriptId: project.startupScriptId,
                scriptName: startupScriptAsset?.name ?? null,
                function: project.startupFunction,
              }
            : null,
        screens: {
          total: screens.length,
          groups: screenGroups.map((group) => {
            const list = screensByGroupId.get(group.id) ?? [];
            return {
              id: group.id,
              name: group.name,
              parentId: group.parentId,
              screenCount: list.length,
              screens: list,
            };
          }),
          ungrouped: {
            screenCount: ungroupedScreens.length,
            screens: ungroupedScreens,
          },
        },
        datasources: nonInternalDatasources,
        tagCount: externalTagCount,
        variableCount,
        databaseConnectionCount,
        scripts,
        languages,
        glossaryTermCount,
        monitoring: {
          alarmCount,
          enabledAlarmCount,
          historizedTagCount,
        },
      };
    },
  },
];
