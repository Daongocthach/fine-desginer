import {
  BadRequestException,
  Injectable,
  Logger,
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
  PutGlossaryDto,
  PutProjectLanguagesDto,
  TranslateGlossaryDto,
} from './dto/project-localization.dto';
import { promoteDefaultLanguage } from './project-default-language';
import { GlossaryMergeUndo, ProjectGlossary } from './project-glossary';
import { removeProjectLanguages } from './project-language-removal';
import { ProjectTranslator } from './project-translator';
export type { GlossaryMergeUndo } from './project-glossary';

@Injectable()
export class ProjectLocalizationService {
  private readonly logger = new Logger(ProjectLocalizationService.name);
  private readonly translator: ProjectTranslator;
  private readonly glossary: ProjectGlossary;

  constructor(
    private readonly prisma: PrismaService,
    gateway: AgentGatewayService,
    @Optional() private readonly documents?: DocumentsService,
  ) {
    this.translator = new ProjectTranslator(prisma, gateway, this.logger);
    this.glossary = new ProjectGlossary(prisma, this.translator, (projectId) =>
      this.assertProject(projectId),
    );
  }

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
        await promoteDefaultLanguage(
          this.documents,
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
      const kept = new Set(languages.map((item) => item.locale.toLowerCase()));
      await removeProjectLanguages(
        tx,
        projectId,
        currentLanguages
          .map((item) => item.locale)
          .filter((locale) => !kept.has(locale.toLowerCase())),
      );
    });
    return this.getLanguages(projectId);
  }

  getGlossary(projectId: string) {
    return this.glossary.getGlossary(projectId);
  }

  /** Replaces the whole glossary; texts only for the project's languages. */
  putGlossary(projectId: string, dto: PutGlossaryDto) {
    return this.glossary.putGlossary(projectId, dto);
  }

  /**
   * AI translation of glossary texts from the default language. Nothing is
   * stored: the editor puts the results in its unsaved rows.
   */
  translateGlossary(projectId: string, dto: TranslateGlossaryDto) {
    return this.glossary.translateGlossary(projectId, dto);
  }

  /**
   * Adds glossary terms and fills the empty texts of existing ones; texts
   * already in the glossary are never overwritten. Returns what
   * `revertGlossaryMerge` needs to undo it (designer agent proposals).
   */
  mergeGlossary(
    projectId: string,
    terms: { key: string; texts: Record<string, string> }[],
  ) {
    return this.glossary.mergeGlossary(projectId, terms);
  }

  revertGlossaryMerge(projectId: string, undo: GlossaryMergeUndo) {
    return this.glossary.revertGlossaryMerge(projectId, undo);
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

  aiTranslate(projectId: string, dto: AiTranslateDto) {
    return this.translator.aiTranslate(projectId, dto);
  }

  private async assertProject(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }
}
