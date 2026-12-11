import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import { PrismaService } from '../../../database/prisma.service';
import { parseScriptExports } from '../../../hmi-core';
import { ProjectCodeService } from '../../projects/project-code.service';
import { ProjectStartupService } from '../../projects/project-startup.service';
import { matchCodeAsset, resolveCodeAsset } from './project-refs';
import {
  projectIdSchema,
  type McpProjectTool,
  type McpProjectToolGroup,
} from './project-tool.types';
import { SCRIPT_GUIDE } from './script-guide';
import {
  applyUniqueEdits,
  exportedFunctionNames,
  reqEdits,
  reqRevision,
  reqSource,
  reqString,
  rethrowCodeConflict,
  summarizeUsages,
} from './script-tools.helpers';

/** Project-level MCP tools for scripts, HTML assets and server startup script. */
@Injectable()
export class ScriptProjectTools implements McpProjectToolGroup {
  readonly tools: readonly McpProjectTool[];

  constructor(
    private readonly prisma: PrismaService,
    private readonly projectCode: ProjectCodeService,
    private readonly projectStartup: ProjectStartupService,
  ) {
    this.tools = [
      this.listScriptsTool(),
      this.readScriptTool(),
      this.writeScriptTool(),
      this.editScriptTool(),
      this.deleteScriptTool(),
      this.getStartupScriptTool(),
      this.setStartupScriptTool(),
      this.runStartupScriptTool(),
      this.getScriptGuideTool(),
    ];
  }

  private listScriptsTool(): McpProjectTool {
    return {
      name: 'list_scripts',
      description:
        'Liệt kê script (JS module) và HTML asset của dự án kèm revision, hàm export và tóm tắt nơi sử dụng (không kèm source).',
      scope: 'read',
      permission: ProjectPermission.VIEW,
      inputSchema: {
        type: 'object',
        properties: { projectId: projectIdSchema },
        required: ['projectId'],
      },
      run: async (ctx) => {
        const assets = await this.projectCode.list(ctx.projectId);
        return assets.map((asset) => ({
          id: asset.id,
          kind: asset.kind,
          name: asset.name,
          revision: asset.revision,
          functions: exportedFunctionNames(asset.kind, asset.source),
          usages: summarizeUsages(asset.usages),
        }));
      },
    };
  }

  private readScriptTool(): McpProjectTool {
    return {
      name: 'read_script',
      description:
        'Đọc nội dung source, revision, danh sách hàm export và chi tiết nơi sử dụng của một script/HTML asset theo id hoặc tên.',
      scope: 'read',
      permission: ProjectPermission.VIEW,
      inputSchema: {
        type: 'object',
        properties: {
          projectId: projectIdSchema,
          script: { type: 'string', description: 'Id hoặc tên script/asset.' },
        },
        required: ['projectId', 'script'],
      },
      run: async (ctx, args) => {
        const ref = reqString(args, 'script', 200);
        const assets = await this.projectCode.list(ctx.projectId);
        const asset = matchCodeAsset(assets, ref);
        const parsed =
          asset.kind === 'SCRIPT' ? parseScriptExports(asset.source) : null;
        return {
          id: asset.id,
          kind: asset.kind,
          name: asset.name,
          revision: asset.revision,
          source: asset.source,
          functions: parsed ? parsed.functions : [],
          imports: parsed ? parsed.imports : [],
          usages: asset.usages,
        };
      },
    };
  }

  private writeScriptTool(): McpProjectTool {
    return {
      name: 'write_script',
      description:
        'Tạo mới (không truyền script) hoặc ghi đè (truyền script + revision) một script (kind SCRIPT) hoặc HTML asset (kind HTML).',
      scope: 'write',
      permission: ProjectPermission.EDIT,
      changeScopes: ['code'],
      inputSchema: {
        type: 'object',
        properties: {
          projectId: projectIdSchema,
          script: {
            type: 'string',
            description: 'Id hoặc tên script cần cập nhật (bỏ qua để tạo mới).',
          },
          kind: {
            type: 'string',
            enum: ['SCRIPT', 'HTML'],
            description: 'Loại asset (mặc định SCRIPT khi tạo mới).',
          },
          name: {
            type: 'string',
            description:
              'Tên file (ví dụ "pumps/start.js"). Bắt buộc khi tạo mới.',
          },
          source: { type: 'string', description: 'Toàn bộ mã nguồn.' },
          revision: {
            type: 'integer',
            minimum: 1,
            description:
              'Revision hiện tại từ read_script (bắt buộc khi cập nhật).',
          },
          force: {
            type: 'boolean',
            description:
              'Lưu kể cả khi xóa hàm đang được dùng hoặc đổi tên script đang bị import.',
          },
        },
        required: ['projectId', 'source'],
      },
      run: async (ctx, args) => {
        const source = reqSource(args);
        const scriptRef =
          typeof args.script === 'string' && args.script.trim()
            ? args.script.trim()
            : null;
        if (!scriptRef) {
          const kind = args.kind === undefined ? 'SCRIPT' : String(args.kind);
          if (kind !== 'SCRIPT' && kind !== 'HTML')
            throw new BadRequestException('"kind" phải là SCRIPT hoặc HTML.');
          const name = reqString(args, 'name', 150);
          const created = await this.projectCode.create(ctx.projectId, {
            kind,
            name,
            source,
          });
          return {
            id: created.id,
            kind: created.kind,
            name: created.name,
            revision: created.revision,
            functions: exportedFunctionNames(created.kind, created.source),
          };
        }
        const revision = reqRevision(args);
        const current = await resolveCodeAsset(
          this.prisma,
          ctx.projectId,
          scriptRef,
        );
        if (current.revision !== revision)
          throw new ConflictException(
            `Revision không khớp (gửi ${revision}, hiện tại ${current.revision}). Hãy đọc lại bằng read_script trước khi lưu.`,
          );
        const kind = args.kind === undefined ? current.kind : String(args.kind);
        if (kind !== 'SCRIPT' && kind !== 'HTML')
          throw new BadRequestException('"kind" phải là SCRIPT hoặc HTML.');
        const name =
          args.name === undefined ? current.name : reqString(args, 'name', 150);
        try {
          const saved = await this.projectCode.update(
            ctx.projectId,
            current.id,
            { kind, name, source, revision, force: Boolean(args.force) },
          );
          return {
            id: saved.id,
            kind: saved.kind,
            name: saved.name,
            revision: saved.revision,
            functions: exportedFunctionNames(saved.kind, saved.source),
          };
        } catch (error) {
          rethrowCodeConflict(error);
        }
      },
    };
  }

  private editScriptTool(): McpProjectTool {
    return {
      name: 'edit_script',
      description:
        'Sửa một phần script bằng danh sách {oldText, newText}; mỗi oldText phải xuất hiện đúng 1 lần. Yêu cầu revision từ read_script.',
      scope: 'write',
      permission: ProjectPermission.EDIT,
      changeScopes: ['code'],
      inputSchema: {
        type: 'object',
        properties: {
          projectId: projectIdSchema,
          script: { type: 'string', description: 'Id hoặc tên script/asset.' },
          revision: {
            type: 'integer',
            minimum: 1,
            description: 'Revision hiện tại từ read_script.',
          },
          edits: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                oldText: { type: 'string' },
                newText: { type: 'string' },
              },
              required: ['oldText', 'newText'],
            },
            minItems: 1,
          },
          force: { type: 'boolean' },
        },
        required: ['projectId', 'script', 'revision', 'edits'],
      },
      run: async (ctx, args) => {
        const ref = reqString(args, 'script', 200);
        const revision = reqRevision(args);
        const edits = reqEdits(args);
        const current = await resolveCodeAsset(this.prisma, ctx.projectId, ref);
        if (current.revision !== revision)
          throw new ConflictException(
            `Revision không khớp (gửi ${revision}, hiện tại ${current.revision}). Hãy đọc lại bằng read_script trước khi sửa.`,
          );
        const nextSource = applyUniqueEdits(
          current.source,
          edits,
          current.name,
        );
        if (nextSource.length > 100_000)
          throw new BadRequestException(
            'Mã nguồn sau khi sửa quá dài (tối đa 100000 ký tự).',
          );
        try {
          const saved = await this.projectCode.update(
            ctx.projectId,
            current.id,
            {
              kind: current.kind,
              name: current.name,
              source: nextSource,
              revision,
              force: Boolean(args.force),
            },
          );
          return {
            id: saved.id,
            kind: saved.kind,
            name: saved.name,
            revision: saved.revision,
            editsApplied: edits.length,
            functions: exportedFunctionNames(saved.kind, saved.source),
          };
        } catch (error) {
          rethrowCodeConflict(error);
        }
      },
    };
  }

  private deleteScriptTool(): McpProjectTool {
    return {
      name: 'delete_script',
      description:
        'Xóa một script/HTML asset. Nếu còn đang được dùng thì trả lỗi kèm danh sách usages; force: true để vẫn xóa.',
      scope: 'write',
      permission: ProjectPermission.EDIT,
      changeScopes: ['code'],
      annotations: { readOnlyHint: false, destructiveHint: true },
      inputSchema: {
        type: 'object',
        properties: {
          projectId: projectIdSchema,
          script: { type: 'string', description: 'Id hoặc tên script/asset.' },
          force: {
            type: 'boolean',
            description:
              'Xóa kể cả khi còn được dùng: startup script bị gỡ, action RUN_SCRIPT và import trỏ tới script này sẽ hỏng. Chỉ dùng khi người dùng đồng ý.',
          },
        },
        required: ['projectId', 'script'],
      },
      run: async (ctx, args) => {
        const ref = reqString(args, 'script', 200);
        const asset = await resolveCodeAsset(this.prisma, ctx.projectId, ref);
        try {
          await this.projectCode.remove(
            ctx.projectId,
            asset.id,
            args.force === true,
          );
          return {
            deleted: true,
            id: asset.id,
            name: asset.name,
            kind: asset.kind,
          };
        } catch (error) {
          rethrowCodeConflict(error);
        }
      },
    };
  }

  private getStartupScriptTool(): McpProjectTool {
    return {
      name: 'get_startup_script',
      description:
        'Xem cấu hình startup script chạy trên server của dự án và trạng thái/log lần chạy gần nhất.',
      scope: 'read',
      permission: ProjectPermission.VIEW,
      inputSchema: {
        type: 'object',
        properties: { projectId: projectIdSchema },
        required: ['projectId'],
      },
      run: async (ctx) => {
        const startup = await this.projectStartup.get(ctx.projectId);
        let scriptName: string | null = startup.run?.scriptName ?? null;
        if (startup.scriptId && !scriptName) {
          const asset = await this.prisma.projectCodeAsset.findUnique({
            where: { id: startup.scriptId },
            select: { name: true },
          });
          scriptName = asset?.name ?? null;
        }
        return { ...startup, scriptName };
      },
    };
  }

  private setStartupScriptTool(): McpProjectTool {
    return {
      name: 'set_startup_script',
      description:
        'Đặt hoặc tắt (script: null) hàm startup script server chạy khi dự án khởi động.',
      scope: 'write',
      permission: ProjectPermission.EDIT,
      changeScopes: ['code'],
      inputSchema: {
        type: 'object',
        properties: {
          projectId: projectIdSchema,
          script: {
            type: ['string', 'null'],
            description: 'Id hoặc tên script (kind SCRIPT), hoặc null để tắt.',
          },
          function: {
            type: ['string', 'null'],
            description: 'Tên hàm export (bắt buộc khi script khác null).',
          },
        },
        required: ['projectId', 'script'],
      },
      run: async (ctx, args) => {
        if (args.script === null) {
          const updated = await this.projectStartup.update(ctx.projectId, {
            scriptId: null,
            function: null,
          });
          return { ...updated, scriptName: null };
        }
        const ref = reqString(args, 'script', 200);
        const fn = reqString(args, 'function', 100).trim();
        const asset = await resolveCodeAsset(
          this.prisma,
          ctx.projectId,
          ref,
          'SCRIPT',
        );
        const updated = await this.projectStartup.update(ctx.projectId, {
          scriptId: asset.id,
          function: fn,
        });
        return { ...updated, scriptName: asset.name };
      },
    };
  }

  private runStartupScriptTool(): McpProjectTool {
    return {
      name: 'run_startup_script',
      description:
        'Chạy lại startup script ngay trên server (yêu cầu dự án đang RUNNING và đã cấu hình startup script).',
      scope: 'write',
      permission: ProjectPermission.EDIT,
      changeScopes: ['code'],
      inputSchema: {
        type: 'object',
        properties: { projectId: projectIdSchema },
        required: ['projectId'],
      },
      run: (ctx) => this.projectStartup.runNow(ctx.projectId),
    };
  }

  private getScriptGuideTool(): McpProjectTool {
    return {
      name: 'get_script_guide',
      description:
        'Hướng dẫn viết script và HTML asset trong FineDesign: API ctx.* trên trình duyệt/server, export/import, sự kiện, quy ước {t.key} và ví dụ.',
      scope: 'read',
      permission: ProjectPermission.VIEW,
      target: 'none',
      inputSchema: { type: 'object', properties: {} },
      run: () => SCRIPT_GUIDE,
    };
  }
}
