import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { usedTagIds } from './agent-tool-widgets';
import type { AgentTool, BrowsedNode } from './agent-tool.types';
import { simulationConfig } from './model-part-tools';
import { projectTags } from './project-tags';
import { normalizeText } from './tag-roles';
import {
  objectList,
  oneOf,
  optBoolean,
  optString,
  reqString,
  stringList,
} from './tool-args';

/** Tools that create, import, update, rename and delete project tags. */
export const TAG_ADMIN_TOOL_LIST: AgentTool[] = [
  {
    name: 'create_tags',
    kind: 'propose',
    description:
      'Propose new tags (temporary ids can be bound at once). simulation only for SIMULATOR datasources: {mode:constant|sine|sawtooth|toggle,min?,max?,periodMs?,value?}.',
    args: '{tags:[{datasourceId,name,address,dataType,access?,unit?,simulation?}]}',
    async run(args, context) {
      const items = objectList(args, 'tags', 200);
      const sources = new Map(
        (
          await context.prisma.datasource.findMany({
            where: { projectId: context.draft.screen.projectId },
            select: { id: true, type: true },
          })
        ).map((item) => [item.id, item.type.toUpperCase()]),
      );
      const existing = new Set(
        (await projectTags(context)).map(
          (tag) => `${tag.datasourceId}|${normalizeText(tag.name)}`,
        ),
      );
      const created: { id: string; name: string }[] = [];
      for (const [index, item] of items.entries()) {
        const datasourceId = reqString(item, 'datasourceId', 100);
        if (!sources.has(datasourceId))
          throw new BadRequestException(
            `tags[${index}]: kết nối ${datasourceId} không thuộc dự án.`,
          );
        const name = reqString(item, 'name', 150).trim();
        const key = `${datasourceId}|${normalizeText(name)}`;
        if (existing.has(key))
          throw new BadRequestException(
            `tags[${index}]: đã có tag "${name}" trong kết nối này.`,
          );
        existing.add(key);
        if (
          item.simulation !== undefined &&
          sources.get(datasourceId) !== 'SIMULATOR'
        )
          throw new BadRequestException(
            `tags[${index}]: simulation chỉ dùng cho kết nối SIMULATOR.`,
          );
        const simulation =
          item.simulation === undefined
            ? undefined
            : simulationConfig(item.simulation, `tags[${index}]`);
        const tagId = randomUUID();
        context.draft.addTagOperation({
          type: 'CREATE_TAG',
          tagId,
          tag: {
            datasourceId,
            name,
            ...(simulation ? { metadata: { simulation } } : {}),
            address: reqString(item, 'address', 512).trim(),
            dataType: reqString(item, 'dataType', 50).trim(),
            access: oneOf(
              item,
              'access',
              ['READ', 'WRITE', 'READ_WRITE'] as const,
              'READ',
            ),
            ...(optString(item, 'unit', 50)
              ? { unit: optString(item, 'unit', 50) }
              : {}),
          },
        });
        created.push({ id: tagId, name });
      }
      return { created };
    },
  },
  {
    name: 'import_from_datasource',
    kind: 'propose',
    description: 'Propose tags from OPC UA nodes seen with browse_datasource.',
    args: '{datasourceId,nodeIds[],prefix?}',
    async run(args, context) {
      const datasourceId = reqString(args, 'datasourceId', 100);
      const nodeIds = stringList(args, 'nodeIds', 200, true);
      const prefix = optString(args, 'prefix', 50) ?? '';
      const cache =
        (context.cache.get('nodes') as Map<string, BrowsedNode> | undefined) ??
        new Map();
      const existing = new Set(
        (await projectTags(context))
          .filter((tag) => tag.datasourceId === datasourceId)
          .map((tag) => tag.address),
      );
      const created: { id: string; name: string }[] = [];
      const skipped: string[] = [];
      for (const nodeId of nodeIds) {
        const node = cache.get(`${datasourceId}|${nodeId}`);
        if (!node)
          throw new BadRequestException(
            `Node ${nodeId} chưa được duyệt. Gọi browse_datasource trước.`,
          );
        if (
          node.nodeClass !== 'Variable' ||
          !node.dataType ||
          existing.has(node.nodeId)
        ) {
          skipped.push(node.displayName || nodeId);
          continue;
        }
        const tagId = randomUUID();
        const name = `${prefix}${node.displayName || node.browseName}`.slice(
          0,
          150,
        );
        context.draft.addTagOperation({
          type: 'CREATE_TAG',
          tagId,
          tag: {
            datasourceId,
            name,
            address: node.nodeId,
            dataType: node.dataType,
            access: 'READ',
            metadata: {
              browseName: node.browseName,
              displayName: node.displayName,
              path: node.path,
            },
          },
        });
        created.push({ id: tagId, name });
      }
      return { created, skipped };
    },
  },
  {
    name: 'update_tags',
    kind: 'propose',
    description: 'Propose tag name/unit/dataType/group changes.',
    args: '{updates:[{id,name?,unit?,dataType?,group?}]}',
    async run(args, context) {
      const updates = objectList(args, 'updates', 500);
      const tags = new Map(
        (await projectTags(context)).map((tag) => [tag.id, tag]),
      );
      for (const [index, update] of updates.entries()) {
        const id = reqString(update, 'id', 100);
        const tag = tags.get(id);
        if (!tag)
          throw new BadRequestException(
            `updates[${index}]: tag ${id} không tồn tại.`,
          );
        const patch: Record<string, unknown> = {};
        const name = optString(update, 'name', 150);
        if (name) patch.name = name.trim();
        const unit = optString(update, 'unit', 50);
        if (unit !== undefined) patch.unit = unit;
        const dataType = optString(update, 'dataType', 50);
        if (dataType) patch.dataType = dataType;
        const group = optString(update, 'group', 80);
        if (group !== undefined) {
          const config =
            tag.config && typeof tag.config === 'object'
              ? (tag.config as Record<string, unknown>)
              : {};
          patch.metadata = { ...config, group };
        }
        if (!Object.keys(patch).length) continue;
        context.draft.addTagOperation({
          type: 'UPDATE_TAG',
          tagId: id,
          name: tag.name,
          patch,
        });
      }
      return { updated: updates.length };
    },
  },
  {
    name: 'rename_tags',
    kind: 'propose',
    description:
      'Bulk rename: find→replace in tag names (regex:true for regex), filtered by ids or datasourceId.',
    args: '{find,replace,regex?,ids?,datasourceId?}',
    async run(args, context) {
      const find = reqString(args, 'find', 200);
      const replace = optString(args, 'replace', 200) ?? '';
      const ids = new Set(stringList(args, 'ids', 5000));
      const datasourceId = optString(args, 'datasourceId', 100);
      let pattern: RegExp;
      try {
        pattern = optBoolean(args, 'regex')
          ? new RegExp(find, 'g')
          : new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      } catch {
        throw new BadRequestException('Biểu thức regex không hợp lệ.');
      }
      const tags = (await projectTags(context)).filter(
        (tag) =>
          (!ids.size || ids.has(tag.id)) &&
          (!datasourceId || tag.datasourceId === datasourceId),
      );
      const taken = new Set(
        tags.map((tag) => `${tag.datasourceId}|${normalizeText(tag.name)}`),
      );
      const renamed: { from: string; to: string }[] = [];
      const conflicts: string[] = [];
      for (const tag of tags) {
        const next = tag.name.replace(pattern, replace).trim();
        if (!next || next === tag.name) continue;
        const key = `${tag.datasourceId}|${normalizeText(next)}`;
        if (taken.has(key) && normalizeText(next) !== normalizeText(tag.name)) {
          conflicts.push(`${tag.name} → ${next}`);
          continue;
        }
        if (renamed.length >= 2000) break;
        taken.add(key);
        context.draft.addTagOperation({
          type: 'UPDATE_TAG',
          tagId: tag.id,
          name: tag.name,
          patch: { name: next.slice(0, 150) },
        });
        renamed.push({ from: tag.name, to: next });
      }
      return {
        count: renamed.length,
        sample: renamed.slice(0, 30),
        conflicts: conflicts.slice(0, 30),
      };
    },
  },
  {
    name: 'delete_tags',
    kind: 'propose',
    description:
      'Propose deleting tags that no screen uses (used ones are refused).',
    args: '{ids[]}',
    async run(args, context) {
      const ids = stringList(args, 'ids', 500, true);
      const tags = new Map(
        (await projectTags(context)).map((tag) => [tag.id, tag]),
      );
      const used = await usedTagIds(context, ids);
      const deleted: string[] = [];
      const refused: string[] = [];
      for (const id of ids) {
        const tag = tags.get(id);
        if (!tag) continue;
        if (used.has(id)) {
          refused.push(tag.name);
          continue;
        }
        context.draft.addTagOperation({
          type: 'DELETE_TAG',
          tagId: id,
          name: tag.name,
        });
        deleted.push(tag.name);
      }
      return { deleted, refusedInUse: refused };
    },
  },
];
