/**
 * Phases of ScreensService.saveDesign: reference checks, persisted widget
 * configs and widget translations.
 */
import {
  Prisma,
  TranslationStatus,
  type WidgetDefinition,
} from '@prisma/client';
import {
  jsonObject,
  type prepareDesignActions,
  type prepareDesignBindings,
  type prepareDesignWidgets,
} from './screen-design-input';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  extractTranslatableValues,
  getStringAtPath,
  setValueAtPath,
} from '../../common/localization/widget-localization';
import {
  assertActionReferences,
  sameScriptReference,
} from '../../common/validation/widget-actions';
import { migrateLegacyScript } from '../../hmi-core';

type DesignWidget = ReturnType<typeof prepareDesignWidgets>[number];
type DesignBinding = ReturnType<typeof prepareDesignBindings>[number];
type DesignAction = ReturnType<typeof prepareDesignActions>[number];
/** A widget row of the screen before the save. */
export type PreviousDesignWidget = Prisma.WidgetGetPayload<{
  select: { id: true; type: true; config: true; translations: true };
}>;

/** Every bound tag, and every extra tag of a binding formula, belongs to the project. */
export async function assertDesignBindingTags(
  tx: Prisma.TransactionClient,
  projectId: string,
  bindings: DesignBinding[],
) {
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
          projectId: projectId,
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
      if (tag.projectId !== projectId) {
        throw new BadRequestException(
          'Widget binding tag must belong to the same project',
        );
      }
    }
  }
}

/**
 * RUN_SCRIPT references: a new or changed action must point at an exported
 * function; an unchanged one was accepted before (a script saved with
 * `force` may have dropped the function since) and does not block saving
 * the rest of the screen.
 */
export async function assertDesignActionReferences(
  tx: Prisma.TransactionClient,
  id: string,
  projectId: string,
  actions: DesignAction[],
) {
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
    projectId,
    actions.map((action) => ({
      ...action,
      label: `Widget ${action.widgetName}`,
      unchanged: sameScriptReference(action, previousActions.get(action.id)),
    })),
  );
}

/**
 * Config stored for every submitted widget. Legacy script keys become
 * RUN_SCRIPT actions, which are appended to `actions`.
 */
export function persistedDesignConfigs(
  widgets: DesignWidget[],
  actions: DesignAction[],
  definitionsByType: Map<string, WidgetDefinition>,
  previousById: Map<string, PreviousDesignWidget>,
  editingDefault: boolean,
) {
  const persistedConfigByWidget = new Map<string, Record<string, unknown>>();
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
    const previousConfig = jsonObject(previous?.config ?? {});
    // The designer always sends the full config, so catalog defaults are
    // not merged here: a key the user removed must stay removed. New
    // widgets from other clients get defaults via POST /widgets.
    const canonicalBase =
      !editingDefault && previous?.type === widget.type ? previousConfig : {};
    const persistedConfig = structuredClone({
      ...canonicalBase,
      ...(widget.config ?? {}),
    });
    if (!editingDefault) {
      for (const localized of submittedLocalizedByWidget.get(widget.id) ?? []) {
        const sourceValue = getStringAtPath(canonicalBase, localized.property);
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
  return { persistedConfigByWidget, submittedLocalizedByWidget };
}

/** Source texts and translations of the saved widgets in the editing locale. */
export async function syncDesignTranslations(
  tx: Prisma.TransactionClient,
  save: {
    projectId: string;
    widgets: DesignWidget[];
    previousById: Map<string, PreviousDesignWidget>;
    persistedConfigByWidget: Map<string, Record<string, unknown>>;
    submittedLocalizedByWidget: Map<
      string,
      ReturnType<typeof extractTranslatableValues>
    >;
    editingDefault: boolean;
    editingLocale: string;
    defaultLanguage: { locale: string };
  },
) {
  const {
    projectId,
    widgets,
    previousById,
    persistedConfigByWidget,
    submittedLocalizedByWidget,
    editingDefault,
    editingLocale,
    defaultLanguage,
  } = save;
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
        if (previousSource !== undefined && previousSource !== sourceValue) {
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
          projectId: projectId,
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
