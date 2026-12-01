import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { GlossaryMergeUndo } from '../projects/project-localization.service';
import type { SaveScreenDesignDto } from '../screens/dto/save-screen-design.dto';
import { ScreensService } from '../screens/screens.service';
import { TagsService } from '../tags/tags.service';
import { AgentConversationsService } from './agent-conversations.service';
import {
  AgentDesignOperationDto,
  AgentScreenOperationDto,
  AgentTagOperationDto,
  ApplyAgentProposalDto,
} from './dto/agent-design-operation.dto';
import { applyDesignOperations } from './tools/design-operations';

import type { AgentIntegrations } from './agent-integrations';
import type { AgentProposalValidator } from './agent-proposal-validator';
import {
  MAX_APPLY_REBASE_ATTEMPTS,
  definedPatch,
} from './designer-agent.types';

import type { DesignerAgentService } from './designer-agent.service';

/** Saves an accepted proposal: screens, tags, glossary and widget operations. */
export class AgentProposalApplier {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: AgentConversationsService,
    private readonly validator: AgentProposalValidator,
    private readonly integrations: AgentIntegrations,
    private readonly validate: DesignerAgentService['validate'],
    private readonly screens?: ScreensService,
    private readonly tags?: TagsService,
  ) {}

  async apply(screenId: string, userId: string, dto: ApplyAgentProposalDto) {
    const tagOperations = dto.tagOperations ?? [];
    const screenOperations = dto.screenOperations ?? [];
    const glossaryOperations = dto.glossaryOperations ?? [];
    const screenDesigns = dto.screenDesigns ?? [];
    if (
      dto.operations.length === 0 &&
      tagOperations.length === 0 &&
      screenOperations.length === 0 &&
      glossaryOperations.length === 0 &&
      screenDesigns.every((design) => design.operations.length === 0)
    )
      throw new BadRequestException('Proposal must contain an operation');
    if (!this.screens)
      throw new ConflictException('Screen design service is unavailable');
    if (tagOperations.length && !this.tags)
      throw new ConflictException('Tag service is unavailable');
    const localization = glossaryOperations.length
      ? await this.integrations.localization()
      : undefined;
    if (glossaryOperations.length && !localization)
      throw new ConflictException('Localization service is unavailable');
    const projectId = (
      await this.prisma.screen.findUnique({
        where: { id: screenId },
        select: { projectId: true },
      })
    )?.projectId;
    if (!projectId) throw new NotFoundException('Screen not found');
    await this.assertProjectScreens(projectId, screenDesigns, screenOperations);

    const screens = await this.createScreens(screenId, screenOperations);
    let glossary: GlossaryMergeUndo | undefined;
    let changes:
      Awaited<ReturnType<typeof this.applyTagOperations>> | undefined;
    const restore: { screenId: string; design: SaveScreenDesignDto }[] = [];
    const undo = async () => {
      // Other screens saved before the failure get their previous design back.
      for (const item of restore.reverse())
        await this.screens!.saveDesign(item.screenId, item.design, {
          source: 'agent',
        }).catch(() => undefined);
      if (changes) await this.rollbackTagChanges(changes);
      if (glossary)
        await localization!
          .revertGlossaryMerge(projectId, glossary)
          .catch(() => undefined);
      await this.removeScreens(screens.created);
    };
    try {
      // Terms first, so the saved `{t.key}` texts resolve at once.
      glossary = glossaryOperations.length
        ? await localization!.mergeGlossary(projectId, glossaryOperations)
        : undefined;
      changes = tagOperations.length
        ? await this.applyTagOperations(screenId, tagOperations)
        : undefined;
      const remap = (operations: AgentDesignOperationDto[]) =>
        this.remapScreenIds(
          changes ? this.remapTagIds(operations, changes.created) : operations,
          screens.ids,
        );
      const otherScreens: { id: string; name: string }[] = [];
      for (const design of screenDesigns) {
        if (!design.operations.length) continue;
        const target = screens.ids.get(design.screenId) ?? design.screenId;
        if (!screens.created.includes(target)) {
          const stored = await this.validator.getContext(target);
          restore.push({
            screenId: target,
            design: this.validator.documentFromContext(stored),
          });
        }
        const saved = await this.saveOperations(
          target,
          remap(design.operations),
        );
        otherScreens.push({ id: target, name: saved.name });
      }
      const saved = await this.saveOperations(screenId, remap(dto.operations));
      const deleted = changes
        ? await this.deleteUnusedTags(screenId, tagOperations)
        : undefined;
      if (dto.messageId)
        await this.conversations
          .markApplied({ projectId, userId }, dto.messageId)
          .catch(() => undefined);
      return {
        ...saved,
        ...(changes
          ? {
              tagChanges: {
                created: changes.created.size,
                updated: changes.restore.length,
                deleted: deleted?.deleted ?? 0,
                skipped: deleted?.skipped ?? [],
              },
            }
          : {}),
        ...(screenOperations.length
          ? { screenChanges: { created: screens.created.length } }
          : {}),
        ...(otherScreens.length ? { otherScreens } : {}),
        ...(glossary
          ? {
              glossaryChanges: {
                created: glossary.created.length,
                updated: glossary.previous.length,
              },
            }
          : {}),
      };
    } catch (error) {
      await undo();
      throw error;
    }
  }

  /**
   * Other screens of a proposal must be stored screens of the same project,
   * or placeholders of its CREATE_SCREEN operations.
   */
  async assertProjectScreens(
    projectId: string,
    designs: { screenId: string }[],
    screenOperations: AgentScreenOperationDto[],
  ) {
    const placeholders = new Set(screenOperations.map((item) => item.screenId));
    const ids = designs
      .map((design) => design.screenId)
      .filter((id) => !placeholders.has(id));
    if (!ids.length) return;
    const found = await this.prisma.screen.count({
      where: { id: { in: ids }, projectId },
    });
    if (found !== new Set(ids).size)
      throw new BadRequestException('Màn hình của đề xuất không thuộc dự án.');
  }

  /**
   * Creates the screens of a proposal in the project of `screenId`. A screen
   * someone already added under the same name is reused, not duplicated.
   * Returns placeholder → real ids and the ids it created (for rollback).
   */
  async createScreens(screenId: string, operations: AgentScreenOperationDto[]) {
    const ids = new Map<string, string>();
    const created: string[] = [];
    if (!operations.length) return { ids, created };
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { projectId: true },
    });
    if (!screen) throw new NotFoundException('Screen not found');
    const existing = await this.prisma.screen.findMany({
      where: { projectId: screen.projectId },
      select: { id: true, name: true },
    });
    const byName = new Map(
      existing.map((item) => [item.name.trim().toLowerCase(), item.id]),
    );
    try {
      for (const operation of operations) {
        const key = operation.name.toLowerCase();
        let id = byName.get(key);
        if (!id) {
          id = (
            await this.screens!.create({
              projectId: screen.projectId,
              name: operation.name,
              ...(operation.screenType ? { type: operation.screenType } : {}),
            })
          ).id;
          created.push(id);
          byName.set(key, id);
        }
        ids.set(operation.screenId, id);
      }
    } catch (error) {
      await this.removeScreens(created);
      throw error;
    }
    return { ids, created };
  }

  async removeScreens(ids: string[]) {
    for (const id of ids) await this.screens?.remove(id).catch(() => undefined);
  }

  /** Navigation that targets a placeholder screen uses the created one. */
  remapScreenIds(
    operations: AgentDesignOperationDto[],
    ids: ReadonlyMap<string, string>,
  ): AgentDesignOperationDto[] {
    if (!ids.size) return operations;
    return operations.map((operation) => {
      if (!operation.widget) return operation;
      const widget = structuredClone(operation.widget);
      widget.actions = widget.actions?.map((action) => ({
        ...action,
        target:
          action.target && ids.has(action.target)
            ? ids.get(action.target)
            : action.target,
      }));
      const target = widget.config?.targetScreenId;
      if (typeof target === 'string' && ids.has(target))
        widget.config = { ...widget.config, targetScreenId: ids.get(target) };
      return { ...operation, widget } as AgentDesignOperationDto;
    });
  }

  /**
   * Saves widget operations. Stale operations are rebased transparently until
   * this request claims the current revision, so users never regenerate a
   * proposal solely because another editor saved while they were reviewing.
   */
  async saveOperations(
    screenId: string,
    operations: AgentDesignOperationDto[],
  ) {
    for (let attempt = 0; attempt < MAX_APPLY_REBASE_ATTEMPTS; attempt += 1) {
      const context = await this.validator.getContext(screenId);
      const stored = this.validator.documentFromContext(context);
      // A widget removed since the proposal was made is already gone as asked.
      const candidate = applyDesignOperations(stored, operations, {
        ignoreMissingRemovals: true,
      });
      const checked = await this.validate(
        screenId,
        { assistantMessage: 'Đề xuất đã được kiểm tra.', design: candidate },
        undefined,
        this.validator.savedBindings(stored),
      );
      const saved = await this.screens!.saveDesign(
        screenId,
        checked.normalizedProposal.design,
        { expectedVersion: context.screen.designVersion, source: 'agent' },
      );
      if (saved) return saved;
    }
    throw new ConflictException(
      'Màn hình đang được lưu liên tục. Hãy bấm Áp dụng lại; không cần tạo lại đề xuất AI.',
    );
  }

  /** Creates and updates tags; returns what is needed to undo it. */
  async applyTagOperations(
    screenId: string,
    operations: AgentTagOperationDto[],
  ) {
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { projectId: true },
    });
    if (!screen) throw new NotFoundException('Screen not found');
    const projectId = screen.projectId;
    const created = new Map<string, string>();
    const restore: {
      id: string;
      data: {
        name: string;
        unit?: string;
        dataType: string;
        metadata: Record<string, unknown>;
      };
    }[] = [];
    const changes = { created, restore };
    try {
      const creates = operations.filter((item) => item.type === 'CREATE_TAG');
      const groups = new Map<string, AgentTagOperationDto[]>();
      for (const item of creates)
        groups.set(item.tag!.datasourceId, [
          ...(groups.get(item.tag!.datasourceId) ?? []),
          item,
        ]);
      for (const [datasourceId, group] of groups)
        for (let start = 0; start < group.length; start += 500) {
          const chunk = group.slice(start, start + 500);
          const rows = await this.tags!.createBulk({
            projectId,
            datasourceId,
            tags: chunk.map((item) => ({
              externalId: item.tag!.address,
              name: item.tag!.name,
              address: item.tag!.address,
              dataType: item.tag!.dataType,
              access: item.tag!.access ?? 'READ',
              ...(item.tag!.unit ? { unit: item.tag!.unit } : {}),
              ...(item.tag!.metadata ? { metadata: item.tag!.metadata } : {}),
            })),
          });
          (rows ?? []).forEach((row, index) =>
            created.set(chunk[index].tagId, row.id),
          );
        }

      const updates = operations.filter((item) => item.type === 'UPDATE_TAG');
      if (updates.length) {
        const current = await this.prisma.tag.findMany({
          where: { id: { in: updates.map((item) => item.tagId) }, projectId },
          select: {
            id: true,
            name: true,
            unit: true,
            dataType: true,
            config: true,
          },
        });
        const byId = new Map(current.map((tag) => [tag.id, tag]));
        for (const item of updates) {
          const tag = byId.get(item.tagId);
          if (!tag)
            throw new BadRequestException(
              `Tag ${item.name ?? item.tagId} không thuộc dự án.`,
            );
          const patch = definedPatch(item.patch ?? {});
          if (!Object.keys(patch).length) continue;
          await this.tags!.update(item.tagId, patch);
          restore.push({
            id: tag.id,
            data: {
              name: tag.name,
              ...(tag.unit ? { unit: tag.unit } : {}),
              dataType: tag.dataType,
              metadata: this.validator.jsonObject(
                tag.config as Record<string, unknown>,
              ),
            },
          });
        }
      }
    } catch (error) {
      await this.rollbackTagChanges(changes);
      throw error;
    }
    return changes;
  }

  async rollbackTagChanges(changes: {
    created: Map<string, string>;
    restore: { id: string; data: Record<string, unknown> }[];
  }) {
    for (const id of changes.created.values())
      await this.tags?.remove(id).catch(() => undefined);
    for (const item of changes.restore)
      await this.tags?.update(item.id, item.data).catch(() => undefined);
  }

  /** Bindings and write actions that used a placeholder id use the created tag. */
  remapTagIds(
    operations: AgentDesignOperationDto[],
    created: ReadonlyMap<string, string>,
  ): AgentDesignOperationDto[] {
    if (!created.size) return operations;
    return operations.map((operation) => {
      if (!operation.widget) return operation;
      const widget = structuredClone(operation.widget);
      widget.bindings = widget.bindings?.map((binding) => ({
        ...binding,
        tagId: created.get(binding.tagId) ?? binding.tagId,
      }));
      widget.actions = widget.actions?.map((action) => ({
        ...action,
        target:
          action.target && created.has(action.target)
            ? created.get(action.target)
            : action.target,
      }));
      return { ...operation, widget } as AgentDesignOperationDto;
    });
  }

  /** Deletes tags of the proposal that nothing uses once the design is saved. */
  async deleteUnusedTags(screenId: string, operations: AgentTagOperationDto[]) {
    const ids = operations
      .filter((item) => item.type === 'DELETE_TAG')
      .map((item) => item.tagId);
    if (!ids.length) return { deleted: 0, skipped: [] as string[] };
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { projectId: true },
    });
    const [tags, bindings, actions] = await Promise.all([
      this.prisma.tag.findMany({
        where: { id: { in: ids }, projectId: screen?.projectId },
        select: { id: true, name: true },
      }),
      this.prisma.widgetBinding.findMany({
        where: { tagId: { in: ids } },
        select: { tagId: true },
      }),
      this.prisma.widgetAction.findMany({
        where: { target: { in: ids } },
        select: { target: true },
      }),
    ]);
    const used = new Set([
      ...bindings.map((item) => item.tagId),
      ...actions.map((item) => item.target),
    ]);
    const skipped: string[] = [];
    let deleted = 0;
    for (const tag of tags) {
      if (used.has(tag.id)) {
        skipped.push(tag.name);
        continue;
      }
      await this.tags!.remove(tag.id);
      deleted += 1;
    }
    return { deleted, skipped };
  }
}
