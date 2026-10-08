import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, TranslationStatus } from '@prisma/client';
import {
  extractTranslatableValues,
  getStringAtPath,
  hasSamePlaceholders,
  isTranslatableProperty,
  normalizeLocale,
  setValueAtPath,
} from '../../common/localization/widget-localization';
import { PrismaService } from '../../database/prisma.service';
import { AgentGatewayService } from '../designer-agent/agent-gateway.service';
import { DocumentsService } from '../hmi/documents.service';
import {
  AiTranslateDto,
  BulkUpsertTranslationsDto,
  GetTranslationsQueryDto,
  PutProjectLanguagesDto,
} from './dto/project-localization.dto';

interface TranslationCandidate {
  widgetId: string;
  property: string;
  locale: string;
  sourceValue: string;
}

@Injectable()
export class ProjectLocalizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AgentGatewayService,
    @Optional() private readonly documents?: DocumentsService,
  ) {}

  async getLanguages(projectId: string) {
    await this.assertProject(projectId);
    return this.prisma.projectLanguage.findMany({
      where: { projectId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async putLanguages(projectId: string, dto: PutProjectLanguagesDto) {
    const languages = dto.languages.map((language) => ({
      ...language,
      locale: normalizeLocale(language.locale),
      displayName: language.displayName.trim(),
    }));
    if (
      new Set(languages.map((item) => item.locale)).size !== languages.length
    ) {
      throw new BadRequestException(
        'Project languages must have unique locales',
      );
    }
    if (languages.filter((item) => item.isDefault).length !== 1) {
      throw new BadRequestException(
        'A project must have exactly one default language',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.project.findUniqueOrThrow({ where: { id: projectId } });
      const currentLanguages = await tx.projectLanguage.findMany({
        where: { projectId },
      });
      const currentDefault = currentLanguages.find((item) => item.isDefault);
      const requestedDefault = languages.find((item) => item.isDefault)!;

      await tx.projectLanguage.updateMany({
        where: { projectId, isDefault: true },
        data: { isDefault: false },
      });
      for (const language of languages) {
        await tx.projectLanguage.upsert({
          where: {
            projectId_locale: { projectId, locale: language.locale },
          },
          create: { projectId, ...language, isDefault: false },
          update: {
            displayName: language.displayName,
            isDefault: false,
          },
        });
      }
      if (currentDefault && currentDefault.locale !== requestedDefault.locale) {
        await this.promoteDefaultLanguage(
          tx,
          projectId,
          currentDefault.locale,
          requestedDefault.locale,
        );
      }
      await tx.projectLanguage.update({
        where: {
          projectId_locale: {
            projectId,
            locale: requestedDefault.locale,
          },
        },
        data: { isDefault: true },
      });
    });
    return this.getLanguages(projectId);
  }

  async getTranslations(projectId: string, query: GetTranslationsQueryDto) {
    await this.assertProject(projectId);
    const page = query.page;
    const pageSize = query.pageSize;
    const widgets = await this.prisma.widget.findMany({
      where: { screen: { projectId } },
      select: {
        id: true,
        name: true,
        type: true,
        config: true,
        createdAt: true,
        screen: { select: { id: true, name: true, createdAt: true } },
        translations: {
          include: { language: true },
          orderBy: [{ property: 'asc' }, { locale: 'asc' }],
        },
      },
      orderBy: [{ screen: { createdAt: 'asc' } }, { createdAt: 'asc' }],
    });

    const fields = widgets.flatMap((widget) =>
      extractTranslatableValues(widget.config).map((source) => ({
        key: `${widget.id}\u0000${source.property}`,
        widgetId: widget.id,
        property: source.property,
        sourceValue: source.value,
        screen: { id: widget.screen.id, name: widget.screen.name },
        widget: { id: widget.id, name: widget.name, type: widget.type },
        translations: widget.translations
          .filter((translation) => translation.property === source.property)
          .map((translation) => ({
            id: translation.id,
            widgetId: widget.id,
            property: translation.property,
            locale: translation.locale,
            value: translation.value,
            status:
              translation.status !== TranslationStatus.SOURCE &&
              translation.sourceValue !== source.value
                ? TranslationStatus.STALE
                : translation.status,
            sourceValue: translation.sourceValue,
            language: {
              displayName: translation.language.displayName,
              isDefault: translation.language.isDefault,
            },
            screen: { id: widget.screen.id, name: widget.screen.name },
            widget: { id: widget.id, name: widget.name, type: widget.type },
            createdAt: translation.createdAt,
            updatedAt: translation.updatedAt,
          })),
      })),
    );
    const total = fields.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;

    return {
      items: fields.slice(start, start + pageSize),
      page,
      pageSize,
      total,
      totalPages,
      hasNextPage: page < totalPages,
    };
  }

  async bulkUpsert(projectId: string, dto: BulkUpsertTranslationsDto) {
    const translations = dto.translations.map((item) => ({
      ...item,
      locale: normalizeLocale(item.locale),
      property: item.property.trim(),
    }));
    const keys = translations.map(
      (item) => `${item.widgetId}\u0000${item.property}\u0000${item.locale}`,
    );
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException('Duplicate widget translation');
    }
    translations.forEach((item) => {
      if (!isTranslatableProperty(item.property)) {
        throw new BadRequestException(
          `Property is not translatable: ${item.property}`,
        );
      }
    });

    await this.prisma.$transaction(async (tx) => {
      const languages = await tx.projectLanguage.findMany({
        where: { projectId },
      });
      if (languages.length === 0)
        throw new NotFoundException('Project not found');
      const languageByLocale = new Map(
        languages.map((language) => [language.locale, language]),
      );
      const widgets = await tx.widget.findMany({
        where: {
          id: { in: [...new Set(translations.map((item) => item.widgetId))] },
          screen: { projectId },
        },
        select: { id: true, config: true },
      });
      const widgetById = new Map(
        widgets.map((widget) => [
          widget.id,
          {
            id: widget.id,
            config: structuredClone(widget.config as Prisma.JsonObject),
          },
        ]),
      );
      const changedWidgetIds = new Set<string>();
      const sourceChanges: Array<{
        widgetId: string;
        property: string;
        value: string;
      }> = [];

      // Source edits first, so translations in the same batch see the new source.
      const ordered = [...translations].sort(
        (left, right) =>
          Number(languageByLocale.get(right.locale)?.isDefault ?? false) -
          Number(languageByLocale.get(left.locale)?.isDefault ?? false),
      );
      for (const item of ordered) {
        const language = languageByLocale.get(item.locale);
        if (!language) {
          throw new BadRequestException(
            `Language is not configured for project: ${item.locale}`,
          );
        }
        const widget = widgetById.get(item.widgetId);
        if (!widget)
          throw new NotFoundException(`Widget not found: ${item.widgetId}`);
        const currentSource = getStringAtPath(widget.config, item.property);
        if (currentSource === undefined) {
          throw new BadRequestException(
            `Translatable string not found: ${item.property}`,
          );
        }
        if (!hasSamePlaceholders(currentSource, item.value)) {
          throw new BadRequestException(
            `Translation must preserve placeholders: ${item.property}`,
          );
        }
        const status = language.isDefault
          ? TranslationStatus.SOURCE
          : TranslationStatus.MANUAL;
        // Editing the default language edits the widget's source text itself.
        if (language.isDefault && item.value !== currentSource) {
          setValueAtPath(
            widget.config as Record<string, unknown>,
            item.property,
            item.value,
          );
          changedWidgetIds.add(widget.id);
          sourceChanges.push({
            widgetId: widget.id,
            property: item.property,
            value: item.value,
          });
        }
        const sourceValue = language.isDefault ? item.value : currentSource;
        await tx.widgetTranslation.upsert({
          where: {
            widgetId_property_locale: {
              widgetId: item.widgetId,
              property: item.property,
              locale: item.locale,
            },
          },
          create: {
            projectId,
            widgetId: item.widgetId,
            property: item.property,
            locale: item.locale,
            value: item.value,
            sourceValue,
            status,
          },
          update: { value: item.value, sourceValue, status },
        });
      }

      for (const widgetId of changedWidgetIds) {
        await tx.widget.update({
          where: { id: widgetId },
          data: {
            config: widgetById.get(widgetId)!.config as Prisma.InputJsonValue,
          },
        });
      }
      // Widget rows are a projection: the screen document owns the source text.
      await this.documents?.applySourceTexts(tx, sourceChanges);
      // Open editors hold the old source texts; a new design version makes
      // them reload instead of saving those texts back.
      if (changedWidgetIds.size > 0) {
        await tx.screen.updateMany({
          where: { widgets: { some: { id: { in: [...changedWidgetIds] } } } },
          data: { designVersion: { increment: 1 } },
        });
      }
    });
    return { updated: translations.length };
  }

  async aiTranslate(projectId: string, dto: AiTranslateDto) {
    const snapshot = await this.loadTranslationSnapshot(projectId);
    const defaultLanguage = snapshot.languages.find((item) => item.isDefault);
    if (!defaultLanguage) {
      throw new ConflictException('Project does not have a default language');
    }
    const requested = dto.targetLocales?.map(normalizeLocale);
    const targetLanguages = snapshot.languages.filter(
      (item) =>
        !item.isDefault && (!requested || requested.includes(item.locale)),
    );
    if (requested) {
      const configured = new Set(targetLanguages.map((item) => item.locale));
      const missing = requested.find((locale) => !configured.has(locale));
      if (missing) {
        throw new BadRequestException(
          `Target language is not configured for project: ${missing}`,
        );
      }
    }

    const existing = new Map(
      snapshot.widgets.flatMap((widget) =>
        widget.translations.map(
          (translation) =>
            [
              `${widget.id}\u0000${translation.property}\u0000${translation.locale}`,
              translation,
            ] as const,
        ),
      ),
    );
    const candidates: TranslationCandidate[] = [];
    for (const widget of snapshot.widgets) {
      for (const source of extractTranslatableValues(widget.config)) {
        for (const language of targetLanguages) {
          const current = existing.get(
            `${widget.id}\u0000${source.property}\u0000${language.locale}`,
          );
          const needsTranslation =
            !current ||
            current.status === TranslationStatus.STALE ||
            current.sourceValue !== source.value;
          if (
            needsTranslation &&
            (dto.overwriteManual === true ||
              current?.status !== TranslationStatus.MANUAL)
          ) {
            candidates.push({
              widgetId: widget.id,
              property: source.property,
              locale: language.locale,
              sourceValue: source.value,
            });
          }
        }
      }
    }
    if (candidates.length === 0) return { translated: 0, model: null };
    if (candidates.length > 5000) {
      throw new BadRequestException(
        'Too many translations for one AI request; reduce target languages',
      );
    }

    const result = await this.gateway.complete(
      dto.model,
      [
        {
          role: 'system',
          content:
            'Translate UI strings for an industrial SCADA/HMI application. Return only JSON shaped as {"translations":[{"widgetId":"uuid","property":"path","locale":"locale","value":"translation"}]}. Return exactly one item for every input item. Preserve every placeholder token exactly (including duplicates), keep units concise, and do not translate identifiers.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            sourceLocale: defaultLanguage.locale,
            translations: candidates,
          }),
        },
      ],
      false,
      { maxTokens: 16000 },
    );
    const output = this.parseAiOutput(result.content, candidates);

    let translated = 0;
    await this.prisma.$transaction(async (tx) => {
      const widgets = await tx.widget.findMany({
        where: {
          id: { in: [...new Set(candidates.map((item) => item.widgetId))] },
          screen: { projectId },
        },
        select: { id: true, config: true },
      });
      const widgetById = new Map(widgets.map((widget) => [widget.id, widget]));
      for (const item of output) {
        const candidate = candidates.find(
          (source) =>
            source.widgetId === item.widgetId &&
            source.property === item.property &&
            source.locale === item.locale,
        );
        if (!candidate)
          throw new BadGatewayException('AI returned an unknown translation');
        const currentSource = getStringAtPath(
          widgetById.get(item.widgetId)?.config,
          item.property,
        );
        if (currentSource !== candidate.sourceValue) {
          throw new ConflictException(
            'Widget source changed while AI translation was running',
          );
        }
        const current = await tx.widgetTranslation.findUnique({
          where: {
            widgetId_property_locale: {
              widgetId: item.widgetId,
              property: item.property,
              locale: item.locale,
            },
          },
          select: { status: true },
        });
        if (
          current?.status === TranslationStatus.MANUAL &&
          dto.overwriteManual !== true
        ) {
          continue;
        }
        await tx.widgetTranslation.upsert({
          where: {
            widgetId_property_locale: {
              widgetId: item.widgetId,
              property: item.property,
              locale: item.locale,
            },
          },
          create: {
            projectId,
            widgetId: item.widgetId,
            property: item.property,
            locale: item.locale,
            value: item.value,
            sourceValue: candidate.sourceValue,
            status: TranslationStatus.AI,
          },
          update: {
            value: item.value,
            sourceValue: candidate.sourceValue,
            status: TranslationStatus.AI,
          },
        });
        translated += 1;
      }
    });
    return { translated, model: result.model };
  }

  private async promoteDefaultLanguage(
    tx: Prisma.TransactionClient,
    projectId: string,
    previousLocale: string,
    nextLocale: string,
  ) {
    const widgets = await tx.widget.findMany({
      where: { screen: { projectId } },
      select: { id: true, config: true, translations: true },
    });
    // Every widget's source text changes: open editors must reload first.
    await tx.screen.updateMany({
      where: { projectId },
      data: { designVersion: { increment: 1 } },
    });
    for (const widget of widgets) {
      const sources = extractTranslatableValues(widget.config);
      const nextByProperty = new Map(
        widget.translations
          .filter((item) => item.locale === nextLocale)
          .map((item) => [item.property, item]),
      );
      const missing = sources.find((source) => {
        const translation = nextByProperty.get(source.property);
        return (
          !translation ||
          translation.status === TranslationStatus.STALE ||
          translation.sourceValue !== source.value
        );
      });
      if (missing) {
        throw new BadRequestException(
          `Cannot make ${nextLocale} default; missing or stale ${missing.property} on widget ${widget.id}`,
        );
      }
      const nextConfig = structuredClone(
        widget.config as Prisma.JsonObject,
      ) as Record<string, unknown>;
      for (const source of sources) {
        setValueAtPath(
          nextConfig,
          source.property,
          nextByProperty.get(source.property)!.value,
        );
      }
      await tx.widget.update({
        where: { id: widget.id },
        data: { config: nextConfig as Prisma.InputJsonValue },
      });
      // Widget rows are a projection: the screen document owns the source text.
      await this.documents?.applySourceTexts(
        tx,
        sources.map((source) => ({
          widgetId: widget.id,
          property: source.property,
          value: nextByProperty.get(source.property)!.value,
        })),
      );
      for (const source of sources) {
        const nextValue = nextByProperty.get(source.property)!.value;
        await tx.widgetTranslation.updateMany({
          where: {
            widgetId: widget.id,
            property: source.property,
            locale: { notIn: [previousLocale, nextLocale] },
            status: { not: TranslationStatus.MANUAL },
          },
          data: { status: TranslationStatus.STALE },
        });
        await tx.widgetTranslation.upsert({
          where: {
            widgetId_property_locale: {
              widgetId: widget.id,
              property: source.property,
              locale: previousLocale,
            },
          },
          create: {
            projectId,
            widgetId: widget.id,
            property: source.property,
            locale: previousLocale,
            value: source.value,
            sourceValue: nextValue,
            status: TranslationStatus.MANUAL,
          },
          update: {
            value: source.value,
            sourceValue: nextValue,
            status: TranslationStatus.MANUAL,
          },
        });
        await tx.widgetTranslation.upsert({
          where: {
            widgetId_property_locale: {
              widgetId: widget.id,
              property: source.property,
              locale: nextLocale,
            },
          },
          create: {
            projectId,
            widgetId: widget.id,
            property: source.property,
            locale: nextLocale,
            value: nextValue,
            sourceValue: nextValue,
            status: TranslationStatus.SOURCE,
          },
          update: {
            value: nextValue,
            sourceValue: nextValue,
            status: TranslationStatus.SOURCE,
          },
        });
      }
    }
  }

  private async loadTranslationSnapshot(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        languages: { orderBy: { createdAt: 'asc' } },
        screens: {
          select: {
            widgets: {
              select: { id: true, config: true, translations: true },
            },
          },
        },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return {
      languages: project.languages,
      widgets: project.screens.flatMap((screen) => screen.widgets),
    };
  }

  private parseAiOutput(content: string, candidates: TranslationCandidate[]) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new BadGatewayException('AI returned invalid translation JSON');
    }
    const rows =
      parsed && typeof parsed === 'object' && 'translations' in parsed
        ? (parsed as { translations?: unknown }).translations
        : undefined;
    if (!Array.isArray(rows) || rows.length !== candidates.length) {
      throw new BadGatewayException(
        'AI returned an incomplete translation set',
      );
    }
    const expected = new Map(
      candidates.map((item) => [
        `${item.widgetId}\u0000${item.property}\u0000${item.locale}`,
        item,
      ]),
    );
    const seen = new Set<string>();
    return rows.map((row) => {
      if (!row || typeof row !== 'object') {
        throw new BadGatewayException(
          'AI returned an invalid translation item',
        );
      }
      const item = row as Record<string, unknown>;
      if (
        typeof item.widgetId !== 'string' ||
        typeof item.property !== 'string' ||
        typeof item.locale !== 'string' ||
        typeof item.value !== 'string' ||
        item.value.length > 20000
      ) {
        throw new BadGatewayException(
          'AI returned an invalid translation item',
        );
      }
      const key = `${item.widgetId}\u0000${item.property}\u0000${item.locale}`;
      const source = expected.get(key);
      if (!source || seen.has(key)) {
        throw new BadGatewayException(
          'AI returned duplicate or unknown translations',
        );
      }
      if (!hasSamePlaceholders(source.sourceValue, item.value)) {
        throw new BadGatewayException(
          `AI changed placeholders for ${item.property}`,
        );
      }
      seen.add(key);
      return {
        widgetId: item.widgetId,
        property: item.property,
        locale: item.locale,
        value: item.value,
      };
    });
  }

  private async assertProject(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }
}
