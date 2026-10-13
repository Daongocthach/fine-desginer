import { migrateRetiredEquipment } from '../../hmi-core/retired-equipment';
import {
  assertTextTemplateShape,
  assertTextTemplateTags,
} from '../../common/validation/text-template';
import { validateWidgetCode } from '../../common/validation/widget-code';
import {
  assertActionReferences,
  MAX_ACTIONS_PER_SOURCE,
  normalizeAction,
  sameScriptReference,
  withSortOrder,
} from '../../common/validation/widget-actions';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, Role, TranslationStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  extractTranslatableValues,
  getStringAtPath,
  normalizeLocale,
  setValueAtPath,
} from '../../common/localization/widget-localization';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { migrateLegacyScript } from '../../hmi-core';
import { CreateScreenDto } from './dto/create-screen.dto';
import {
  SaveScreenDesignDto,
  ScreenDesignMetadataDto,
  ScreenDesignWidgetDto,
} from './dto/save-screen-design.dto';
import { UpdateScreenDto } from './dto/update-screen.dto';
import { ScreenDesignEvents } from './screen-design-events.service';
import {
  designWidgetInclude,
  syncScreenDocument,
} from './screen-document-sync';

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
          ...this.createData(dto),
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
          ...this.updateData(dto),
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
    const widgets = this.prepareDesignWidgets(dto.widgets);
    const bindings = this.prepareDesignBindings(widgets);
    const actions = this.prepareDesignActions(widgets);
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
      this.assertPopupWidgetBounds(widgets, current.width, current.height);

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

      if (bindings.length > 0) {
        // Extra tags of binding formulas (`formulaTags`) are checked like bound tags.
        const formulaTagIds = bindings.flatMap((binding) => {
          const raw = binding.config.formulaTags;
          return raw && typeof raw === 'object' && !Array.isArray(raw)
            ? Object.values(raw as Record<string, unknown>).filter(
                (id): id is string => typeof id === 'string',
              )
            : [];
        });
        if (formulaTagIds.length) {
          const invalid = formulaTagIds.find(
            (id) =>
              !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
                id,
              ),
          );
          if (invalid)
            throw new BadRequestException(
              `Binding formula tag must be a tag id: ${invalid}`,
            );
          const found = await tx.tag.findMany({
            where: {
              id: { in: [...new Set(formulaTagIds)] },
              projectId: current.projectId,
            },
            select: { id: true },
          });
          const known = new Set(found.map((tag) => tag.id));
          const missing = formulaTagIds.find((id) => !known.has(id));
          if (missing)
            throw new BadRequestException(
              `Binding formula tag must belong to the same project: ${missing}`,
            );
        }
        const tags = await tx.tag.findMany({
          where: {
            id: { in: [...new Set(bindings.map((binding) => binding.tagId))] },
          },
          select: { id: true, projectId: true },
        });
        const tagsById = new Map(tags.map((tag) => [tag.id, tag]));
        for (const binding of bindings) {
          const tag = tagsById.get(binding.tagId);
          if (!tag) {
            throw new BadRequestException(
              `Binding tag not found: ${binding.tagId}`,
            );
          }
          if (tag.projectId !== current.projectId) {
            throw new BadRequestException(
              'Widget binding tag must belong to the same project',
            );
          }
        }
      }

      // RUN_SCRIPT references: a new or changed action must point at an
      // exported function; an unchanged one was accepted before (a script
      // saved with `force` may have dropped the function since) and does not
      // block saving the rest of the screen.
      const previousActions = new Map(
        (actions.some((action) => action.action === 'RUN_SCRIPT')
          ? await tx.widgetAction.findMany({
              where: { widget: { screenId: id }, action: 'RUN_SCRIPT' },
              select: { id: true, action: true, config: true },
            })
          : []
        ).map((action) => [action.id, action]),
      );
      await assertActionReferences(
        tx,
        current.projectId,
        actions.map((action) => ({
          ...action,
          label: `Widget ${action.widgetName}`,
          unchanged: sameScriptReference(
            action,
            previousActions.get(action.id),
          ),
        })),
      );

      if (dto.screen) {
        await this.updateDesignScreen(tx, id, dto.screen);
      }

      const persistedConfigByWidget = new Map<
        string,
        Record<string, unknown>
      >();
      const submittedLocalizedByWidget = new Map(
        widgets.map((widget) => [
          widget.id,
          extractTranslatableValues(widget.config ?? {}),
        ]),
      );
      for (const widget of widgets) {
        const definition = definitionsByType.get(widget.type);
        if (!definition) {
          throw new NotFoundException(
            `Active widget definition not found: ${widget.type}`,
          );
        }
        const previous = previousById.get(widget.id);
        const previousConfig = this.jsonObject(previous?.config ?? {});
        // The designer always sends the full config, so catalog defaults are
        // not merged here: a key the user removed must stay removed. New
        // widgets from other clients get defaults via POST /widgets.
        const canonicalBase =
          !editingDefault && previous?.type === widget.type
            ? previousConfig
            : {};
        const persistedConfig = structuredClone({
          ...canonicalBase,
          ...(widget.config ?? {}),
        });
        if (!editingDefault) {
          for (const localized of submittedLocalizedByWidget.get(widget.id) ??
            []) {
            const sourceValue = getStringAtPath(
              canonicalBase,
              localized.property,
            );
            if (sourceValue !== undefined) {
              setValueAtPath(persistedConfig, localized.property, sourceValue);
            }
          }
        }
        // Legacy script keys merged back from the stored config (editing a
        // translation) become RUN_SCRIPT actions too; rows never keep them.
        const migration = migrateLegacyScript({
          type: widget.type,
          config: persistedConfig,
          actions: actions.filter((action) => action.widgetId === widget.id),
        });
        for (const added of migration.added)
          actions.push({
            id: randomUUID(),
            widgetId: widget.id,
            widgetName: widget.name,
            event: String(added.event),
            action: 'RUN_SCRIPT',
            target: null,
            config: added.config as Record<string, unknown>,
            sortOrder: added.sortOrder ?? 0,
          });
        persistedConfigByWidget.set(widget.id, migration.config);
      }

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

        for (const widget of widgets) {
          const config = persistedConfigByWidget.get(widget.id) ?? {};
          if (
            editingDefault &&
            (previousById.get(widget.id)?.translations.length ?? 0) > 0
          ) {
            const validProperties = extractTranslatableValues(config).map(
              (item) => item.property,
            );
            await tx.widgetTranslation.deleteMany({
              where: {
                widgetId: widget.id,
                ...(validProperties.length > 0
                  ? { property: { notIn: validProperties } }
                  : {}),
              },
            });
          }
          const values = editingDefault
            ? extractTranslatableValues(config)
            : (submittedLocalizedByWidget.get(widget.id) ?? []);
          for (const localized of values) {
            const sourceValue = getStringAtPath(config, localized.property);
            if (sourceValue === undefined) continue;
            if (!editingDefault) {
              const previousTranslation = previousById
                .get(widget.id)
                ?.translations.find(
                  (translation) =>
                    translation.locale === editingLocale &&
                    translation.property === localized.property,
                );
              if (
                previousTranslation?.value === localized.value ||
                (!previousTranslation && localized.value === sourceValue)
              ) {
                continue;
              }
            }
            if (editingDefault) {
              const previousSource = getStringAtPath(
                previousById.get(widget.id)?.config,
                localized.property,
              );
              if (
                previousSource !== undefined &&
                previousSource !== sourceValue
              ) {
                await tx.widgetTranslation.updateMany({
                  where: {
                    widgetId: widget.id,
                    property: localized.property,
                    locale: { not: defaultLanguage.locale },
                    status: { not: TranslationStatus.MANUAL },
                  },
                  data: { status: TranslationStatus.STALE },
                });
              }
            }
            await tx.widgetTranslation.upsert({
              where: {
                widgetId_property_locale: {
                  widgetId: widget.id,
                  property: localized.property,
                  locale: editingLocale,
                },
              },
              create: {
                projectId: current.projectId,
                widgetId: widget.id,
                property: localized.property,
                locale: editingLocale,
                value: editingDefault ? sourceValue : localized.value,
                sourceValue,
                status: editingDefault
                  ? TranslationStatus.SOURCE
                  : TranslationStatus.MANUAL,
              },
              update: {
                value: editingDefault ? sourceValue : localized.value,
                sourceValue,
                status: editingDefault
                  ? TranslationStatus.SOURCE
                  : TranslationStatus.MANUAL,
              },
            });
          }
        }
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

  private createData(dto: CreateScreenDto): Prisma.ScreenUncheckedCreateInput {
    return {
      ...dto,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      background: dto.background?.trim() || '#ffffff',
      config: (dto.config ?? {}) as Prisma.InputJsonValue,
    };
  }

  private updateData(dto: UpdateScreenDto): Prisma.ScreenUncheckedUpdateInput {
    const { width: _width, height: _height, ...screenData } = dto;
    return {
      ...screenData,
      name: dto.name?.trim(),
      description:
        dto.description === undefined
          ? undefined
          : dto.description.trim() || null,
      background:
        dto.background === undefined
          ? undefined
          : dto.background.trim() || null,
      config: dto.config as Prisma.InputJsonValue | undefined,
    };
  }

  private async updateDesignScreen(
    tx: Prisma.TransactionClient,
    id: string,
    dto: ScreenDesignMetadataDto,
  ) {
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

    await this.assertScreenRuntimeConfig(tx, current.projectId, id, dto.config);
    const { width: _width, height: _height, ...screenData } = dto;
    return tx.screen.update({
      where: { id },
      data: {
        ...screenData,
        name: dto.name?.trim(),
        description:
          dto.description === undefined
            ? undefined
            : dto.description.trim() || null,
        type,
        width: current.project.screenWidth,
        height: current.project.screenHeight,
        background:
          dto.background === undefined
            ? undefined
            : dto.background.trim() || null,
        config: dto.config as Prisma.InputJsonValue | undefined,
      },
    });
  }

  private prepareDesignWidgets(input: ScreenDesignWidgetDto[]) {
    const widgets = input.map((source) => {
      const widget = migrateRetiredEquipment(source);
      return {
        ...widget,
        id: widget.id ?? randomUUID(),
        type: widget.type.trim().toUpperCase(),
        name: widget.name.trim(),
      };
    });
    const ids = new Set<string>();
    for (const widget of widgets) {
      if (!widget.name)
        throw new BadRequestException('Widget name is required');
      if (ids.has(widget.id)) {
        throw new BadRequestException(`Duplicate widget id: ${widget.id}`);
      }
      ids.add(widget.id);
      this.assertValidPosition(widget);
      assertTextTemplateShape(widget.config, widget.name);
    }

    for (const widget of widgets) {
      if (!widget.parentWidgetId) continue;
      if (
        widget.parentWidgetId === widget.id ||
        !ids.has(widget.parentWidgetId)
      ) {
        throw new BadRequestException(
          'Parent widget must belong to the submitted screen design',
        );
      }
    }
    this.assertNoWidgetCycles(widgets);
    return widgets;
  }

  /**
   * `config.masterScreenId` (frame screen) must be another screen of the same
   * project that has no master itself; `config.scaleMode` one of the runtime modes.
   */
  private async assertScreenRuntimeConfig(
    tx: Prisma.TransactionClient,
    projectId: string,
    screenId: string,
    config: Record<string, unknown> | undefined,
  ) {
    if (!config) return;
    const scaleMode = config.scaleMode;
    if (
      scaleMode !== undefined &&
      scaleMode !== null &&
      !['fit', 'fitWidth', 'stretch', 'none'].includes(String(scaleMode))
    )
      throw new BadRequestException(
        'config.scaleMode must be fit, fitWidth, stretch or none',
      );
    const masterId = config.masterScreenId;
    if (masterId === undefined || masterId === null || masterId === '') return;
    if (
      typeof masterId !== 'string' ||
      masterId === screenId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        masterId,
      )
    )
      throw new BadRequestException(
        'config.masterScreenId must be another screen of the project',
      );
    const master = await tx.screen.findFirst({
      where: { id: masterId, projectId },
      select: { config: true },
    });
    if (!master)
      throw new BadRequestException(
        'config.masterScreenId must be another screen of the project',
      );
    const masterConfig = this.jsonObject(master.config ?? {});
    if (masterConfig.masterScreenId)
      throw new BadRequestException(
        'The master screen uses a master screen itself; only one level is supported',
      );
  }

  private prepareDesignBindings(
    widgets: Array<ScreenDesignWidgetDto & { id: string }>,
  ) {
    const bindings: Array<{
      id: string;
      widgetId: string;
      tagId: string;
      property: string;
      bindingType: 'READ' | 'WRITE' | 'TWO_WAY';
      config: Record<string, unknown>;
    }> = [];
    for (const widget of widgets) {
      const properties = new Set<string>();
      for (const binding of widget.bindings ?? []) {
        const property = binding.property.trim();
        if (!property) {
          throw new BadRequestException('Binding property is required');
        }
        if (properties.has(property)) {
          throw new BadRequestException(
            `Duplicate binding property on widget: ${property}`,
          );
        }
        properties.add(property);
        bindings.push({
          id: binding.id ?? randomUUID(),
          widgetId: widget.id,
          tagId: binding.tagId,
          property,
          bindingType: binding.bindingType ?? 'READ',
          config: {
            ...(binding.config ?? binding.transform ?? {}),
            ...(binding.expression === undefined
              ? {}
              : { expression: binding.expression }),
          },
        });
      }
    }
    return bindings;
  }

  /**
   * Actions of every widget, normalized (upper-case names, aliases resolved),
   * checked against the event model and numbered within each event chain.
   */
  private prepareDesignActions(
    widgets: Array<ScreenDesignWidgetDto & { id: string }>,
  ) {
    return widgets.flatMap((widget) => {
      const list = widget.actions ?? [];
      if (list.length > MAX_ACTIONS_PER_SOURCE)
        throw new BadRequestException(
          `Widget ${widget.name}: at most ${MAX_ACTIONS_PER_SOURCE} actions`,
        );
      const normalized = list.map((action) => {
        if (!action.event.trim() || !(action.action ?? action.type)?.trim()) {
          throw new BadRequestException(
            'Widget action event and action are required',
          );
        }
        return {
          ...normalizeAction(action, 'widget', `Widget ${widget.name}`),
          id: action.id ?? randomUUID(),
          widgetId: widget.id,
          widgetName: widget.name,
          sortOrder: action.sortOrder,
        };
      });
      return withSortOrder(normalized);
    });
  }

  private assertValidPosition(widget: ScreenDesignWidgetDto) {
    const position = widget.position;
    if (!position) return;
    if (
      (position.x !== undefined &&
        (!Number.isFinite(position.x) ||
          position.x < -1000000 ||
          position.x > 1000000)) ||
      (position.y !== undefined &&
        (!Number.isFinite(position.y) ||
          position.y < -1000000 ||
          position.y > 1000000)) ||
      (position.rotation !== undefined &&
        (!Number.isFinite(position.rotation) ||
          position.rotation < -36000 ||
          position.rotation > 36000)) ||
      (position.zIndex !== undefined &&
        (!Number.isInteger(position.zIndex) ||
          position.zIndex < -1000000 ||
          position.zIndex > 1000000))
    ) {
      throw new BadRequestException(
        'Widget position contains an invalid value',
      );
    }
    if (
      (position.width !== undefined &&
        (!Number.isFinite(position.width) ||
          position.width < 1 ||
          position.width > 100000)) ||
      (position.height !== undefined &&
        (!Number.isFinite(position.height) ||
          position.height < 1 ||
          position.height > 100000))
    ) {
      throw new BadRequestException(
        'Widget width and height must be between 1 and 100000',
      );
    }
  }

  private assertNoWidgetCycles(
    widgets: Array<ScreenDesignWidgetDto & { id: string }>,
  ) {
    const parentById = new Map(
      widgets.map((widget) => [widget.id, widget.parentWidgetId ?? null]),
    );
    for (const widget of widgets) {
      const visited = new Set<string>();
      let current: string | null | undefined = widget.id;
      while (current) {
        if (visited.has(current)) {
          throw new BadRequestException(
            'Widget hierarchy cannot contain cycles',
          );
        }
        visited.add(current);
        current = parentById.get(current);
      }
    }
  }

  private assertPopupWidgetBounds(
    widgets: Array<ScreenDesignWidgetDto & { id: string }>,
    screenWidth: number,
    screenHeight: number,
  ) {
    const widgetsById = new Map(widgets.map((widget) => [widget.id, widget]));
    for (const widget of widgets) {
      if (widget.type !== 'POPUP') continue;
      const position = widget.position;
      const parent = widget.parentWidgetId
        ? widgetsById.get(widget.parentWidgetId)
        : undefined;
      const ownerPosition = parent?.position;
      const owner = parent
        ? {
            x: ownerPosition?.x ?? 0,
            y: ownerPosition?.y ?? 0,
            width: ownerPosition?.width ?? 100,
            height: ownerPosition?.height ?? 100,
          }
        : { x: 0, y: 0, width: screenWidth, height: screenHeight };
      const parentOwner = parent
        ? {
            x: Math.max(0, owner.x),
            y: Math.max(0, owner.y),
            width: Math.max(
              0,
              Math.min(screenWidth, owner.x + owner.width) -
                Math.max(0, owner.x),
            ),
            height: Math.max(
              0,
              Math.min(screenHeight, owner.y + owner.height) -
                Math.max(0, owner.y),
            ),
          }
        : owner;
      const x = position?.x ?? 0;
      const y = position?.y ?? 0;
      const width = position?.width ?? 600;
      const height = position?.height ?? 400;
      if (
        (position?.rotation ?? 0) !== 0 ||
        x < parentOwner.x ||
        y < parentOwner.y ||
        x + width > parentOwner.x + parentOwner.width ||
        y + height > parentOwner.y + parentOwner.height
      ) {
        throw new BadRequestException(
          'Popup widget must stay inside its parent component or screen and cannot be rotated',
        );
      }
    }
  }

  private jsonObject(value: Prisma.JsonValue): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }
}
