import { migrateRetiredEquipment } from '../../hmi-core/retired-equipment';
import { assertTextTemplateTags } from '../../common/validation/text-template';
import { validateWidgetCode } from '../../common/validation/widget-code';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { normalizeLocale } from '../../common/localization/widget-localization';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { CreateScreenDto } from './dto/create-screen.dto';
import { SaveScreenDesignDto } from './dto/save-screen-design.dto';
import { UpdateScreenDto } from './dto/update-screen.dto';
import { ScreenDesignEvents } from './screen-design-events.service';
import {
  designWidgetInclude,
  syncScreenDocument,
} from './screen-document-sync';
import {
  assertPopupWidgetBounds,
  createData,
  prepareDesignActions,
  prepareDesignBindings,
  prepareDesignWidgets,
  updateData,
  updateDesignScreen,
} from './screen-design-input';
import {
  assertDesignActionReferences,
  assertDesignBindingTags,
  persistedDesignConfigs,
  syncDesignTranslations,
} from './screen-design-save';

/** 409 code of a design save based on an outdated `designVersion`. */
export const DESIGN_VERSION_CONFLICT = 'DESIGN_VERSION_CONFLICT';

@Injectable()
export class ScreensService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly events?: ScreenDesignEvents,
  ) {}
  async findAll(user: AuthUser, projectId?: string) {
    const where: Prisma.ScreenWhereInput =
      user.role === Role.ADMIN
        ? {}
        : { project: { members: { some: { userId: user.id } } } };
    if (projectId) {
      where.projectId = projectId;
    }
    return this.prisma.screen.findMany({
      where,
      orderBy: [{ isStartup: 'desc' }, { createdAt: 'asc' }],
    });
  }
  async create(dto: CreateScreenDto) {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.findUniqueOrThrow({
        where: { id: dto.projectId },
        select: { screenWidth: true, screenHeight: true },
      });
      const type = 'PAGE';
      if (dto.isStartup) {
        await tx.screen.updateMany({
          where: { projectId: dto.projectId, isStartup: true },
          data: { isStartup: false },
        });
      }
      return tx.screen.create({
        data: {
          ...createData(dto),
          type,
          isStartup: dto.isStartup,
          width: project.screenWidth,
          height: project.screenHeight,
        },
      });
    });
  }
  findOne(id: string) {
    return this.prisma.screen
      .findUniqueOrThrow({
        where: { id },
        include: { widgets: true },
      })
      .then((screen) => ({
        ...screen,
        widgets: screen.widgets.map((widget) =>
          migrateRetiredEquipment({
            ...widget,
            config: widget.config as Record<string, unknown>,
          }),
        ),
      }));
  }
  async update(id: string, dto: UpdateScreenDto) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.screen.findUniqueOrThrow({
        where: { id },
        select: {
          projectId: true,
          type: true,
          isStartup: true,
          project: { select: { screenWidth: true, screenHeight: true } },
        },
      });
      const type = 'PAGE';
      if (dto.isStartup) {
        await tx.screen.updateMany({
          where: {
            projectId: current.projectId,
            isStartup: true,
            id: { not: id },
          },
          data: { isStartup: false },
        });
      }
      const updated = await tx.screen.update({
        where: { id },
        data: {
          ...updateData(dto),
          type,
          width: current.project.screenWidth,
          height: current.project.screenHeight,
          designVersion: { increment: 1 },
        },
      });
      // The document owns the background; keep it in sync (new revision) so
      // the screen row and the document never disagree.
      if (dto.background !== undefined) {
        const row = await tx.screenDocumentRow.findUnique({
          where: { screenId: id },
        });
        if (row) {
          const document = row.document as Prisma.JsonObject;
          const screen = (document.screen ?? {}) as Prisma.JsonObject;
          await tx.screenDocumentRow.update({
            where: { screenId: id },
            data: {
              revision: row.revision + 1,
              document: {
                ...document,
                revision: row.revision + 1,
                screen: { ...screen, background: updated.background },
              } as Prisma.InputJsonValue,
            },
          });
        }
      }
      return updated;
    });
  }

  /**
   * Replaces a screen's editable document in one transaction.
   *
   * The replace semantics make JSON editing predictable: the submitted list
   * is the complete list of widgets after save. Existing widget IDs are kept
   * when supplied, while new widgets receive server-generated UUIDs.
   */
  async saveDesign(
    id: string,
    dto: SaveScreenDesignDto,
    options: { expectedVersion?: number; rejectStale?: boolean } = {},
  ) {
    const widgets = prepareDesignWidgets(dto.widgets);
    const bindings = prepareDesignBindings(widgets);
    const actions = prepareDesignActions(widgets);
    let savedLocale = '';
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await tx.screen.findUnique({
        where: { id },
        select: {
          projectId: true,
          width: true,
          height: true,
          project: {
            select: {
              languages: {
                select: { locale: true, isDefault: true },
              },
            },
          },
        },
      });
      if (!current) throw new NotFoundException('Screen not found');
      assertPopupWidgetBounds(widgets, current.width, current.height);

      const defaultLanguage = current.project.languages.find(
        (language) => language.isDefault,
      );
      if (!defaultLanguage) {
        throw new ConflictException('Project does not have a default language');
      }
      const editingLocale = normalizeLocale(
        dto.editingLocale ?? defaultLanguage.locale,
      );
      if (
        !current.project.languages.some(
          (language) => language.locale === editingLocale,
        )
      ) {
        throw new BadRequestException(
          `Language is not configured for project: ${editingLocale}`,
        );
      }
      const editingDefault = editingLocale === defaultLanguage.locale;
      savedLocale = editingLocale;
      // The save replaces every widget of the screen, so a writer holding an
      // older version would bring back widgets deleted since. A save with a
      // version claims it atomically: the editor gets a 409 (rejectStale),
      // AI apply gets null and rebases. Saves without a version still win.
      if (options.expectedVersion === undefined) {
        await tx.screen.update({
          where: { id },
          data: { designVersion: { increment: 1 } },
        });
      } else {
        const claimed = await tx.screen.updateMany({
          where: { id, designVersion: options.expectedVersion },
          data: { designVersion: { increment: 1 } },
        });
        if (claimed.count !== 1) {
          if (!options.rejectStale) return null;
          const latest = await tx.screen.findUnique({
            where: { id },
            select: { designVersion: true },
          });
          throw new ConflictException({
            message: 'The screen design was changed elsewhere',
            code: DESIGN_VERSION_CONFLICT,
            currentVersion: latest?.designVersion,
          });
        }
      }

      const previousWidgets = await tx.widget.findMany({
        where: { screenId: id },
        select: { id: true, type: true, config: true, translations: true },
      });
      const previousById = new Map(
        previousWidgets.map((widget) => [widget.id, widget]),
      );

      const definitions = await tx.widgetDefinition.findMany({
        where: {
          type: { in: [...new Set(widgets.map((widget) => widget.type))] },
          isActive: true,
        },
      });
      const definitionsByType = new Map(
        definitions.map((definition) => [definition.type, definition]),
      );
      for (const widget of widgets) {
        await validateWidgetCode(tx, current.projectId, widget.config ?? {});
        if (!definitionsByType.has(widget.type)) {
          throw new NotFoundException(
            `Active widget definition not found: ${widget.type}`,
          );
        }
      }

      await assertTextTemplateTags(
        tx,
        current.projectId,
        widgets.map((widget) => widget.config),
      );

      await assertDesignBindingTags(tx, current.projectId, bindings);
      await assertDesignActionReferences(tx, id, current.projectId, actions);

      if (dto.screen) {
        await updateDesignScreen(tx, id, dto.screen);
      }

      const { persistedConfigByWidget, submittedLocalizedByWidget } =
        persistedDesignConfigs(
          widgets,
          actions,
          definitionsByType,
          previousById,
          editingDefault,
        );

      // Widget rows are replaced as one document. Translation rows are copied
      // before the cascade and restored for every surviving widget ID below.
      await tx.widget.deleteMany({ where: { screenId: id } });
      if (widgets.length > 0) {
        await tx.widget.createMany({
          data: widgets.map((widget) => {
            const definition = definitionsByType.get(widget.type);
            if (!definition) {
              throw new NotFoundException(
                `Active widget definition not found: ${widget.type}`,
              );
            }
            return {
              id: widget.id,
              screenId: id,
              type: widget.type,
              name: widget.name,
              parentWidgetId: null,
              x: widget.position?.x ?? 0,
              y: widget.position?.y ?? 0,
              width: widget.position?.width ?? definition.defaultWidth,
              height: widget.position?.height ?? definition.defaultHeight,
              rotation: widget.position?.rotation ?? 0,
              zIndex: widget.position?.zIndex ?? 0,
              visible: widget.visible ?? widget.type !== 'POPUP',
              locked: widget.locked ?? false,
              config: persistedConfigByWidget.get(
                widget.id,
              ) as Prisma.InputJsonValue,
            };
          }),
        });

        const survivingIds = new Set(widgets.map((widget) => widget.id));
        const translationsToRestore = previousWidgets.flatMap((widget) =>
          survivingIds.has(widget.id) ? widget.translations : [],
        );
        if (translationsToRestore.length > 0) {
          await tx.widgetTranslation.createMany({
            data: translationsToRestore.map((translation) => ({
              id: translation.id,
              projectId: translation.projectId,
              widgetId: translation.widgetId,
              property: translation.property,
              locale: translation.locale,
              value: translation.value,
              status: translation.status,
              sourceValue: translation.sourceValue,
              createdAt: translation.createdAt,
              updatedAt: translation.updatedAt,
            })),
          });
        }

        // Insert all rows without parents first. This avoids depending on
        // payload order when a child appears before its parent in the JSON.
        for (const widget of widgets) {
          if (widget.parentWidgetId) {
            await tx.widget.update({
              where: { id: widget.id },
              data: { parentWidgetId: widget.parentWidgetId },
            });
          }
        }

        if (bindings.length > 0) {
          await tx.widgetBinding.createMany({
            data: bindings.map((binding) => ({
              id: binding.id,
              widgetId: binding.widgetId,
              tagId: binding.tagId,
              property: binding.property,
              bindingType: binding.bindingType,
              config: binding.config as Prisma.InputJsonValue,
            })),
          });
        }

        if (actions.length > 0) {
          await tx.widgetAction.createMany({
            data: actions.map((action) => ({
              id: action.id,
              widgetId: action.widgetId,
              event: action.event,
              action: action.action,
              target: action.target,
              config: action.config as Prisma.InputJsonValue,
              sortOrder: action.sortOrder,
            })),
          });
        }

        await syncDesignTranslations(tx, {
          projectId: current.projectId,
          widgets,
          previousById,
          persistedConfigByWidget,
          submittedLocalizedByWidget,
          editingDefault,
          editingLocale,
          defaultLanguage,
        });
      }

      const saved = await tx.screen.findUniqueOrThrow({
        where: { id },
        include: {
          widgets: {
            include: designWidgetInclude,
            orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
          },
        },
      });
      await syncScreenDocument(tx, saved);
      return saved;
    });
    // After commit: open editors of the screen learn about the new version.
    if (result)
      this.events?.emitSaved({
        screenId: id,
        designVersion: result.designVersion,
        locale: savedLocale,
        clientId: dto.clientId,
      });
    return result;
  }

  remove(id: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const screen = await tx.screen.findUniqueOrThrow({
          where: { id },
          select: { projectId: true, isStartup: true },
        });
        const screenCount = await tx.screen.count({
          where: { projectId: screen.projectId },
        });

        if (screenCount <= 1) {
          throw new ConflictException(
            'A project must have at least one screen',
          );
        }

        if (screen.isStartup) {
          const nextStartup = await tx.screen.findFirstOrThrow({
            where: { projectId: screen.projectId, id: { not: id } },
            orderBy: { createdAt: 'asc' },
            select: { id: true },
          });
          await tx.screen.update({
            where: { id: nextStartup.id },
            data: { isStartup: true },
          });
        }

        return tx.screen.delete({ where: { id } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}
