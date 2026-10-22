import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, TranslationStatus } from '@prisma/client';
import {
  extractTranslatableValues,
  getStringAtPath,
  GLOSSARY_KEY_PATTERN,
  GLOSSARY_MAX_TERMS,
  GLOSSARY_TEXT_MAX_LENGTH,
  hasSamePlaceholders,
  isTranslatableProperty,
  normalizeLocale,
  placeholders,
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

interface TranslationCandidate {
  widgetId: string;
  property: string;
  locale: string;
  sourceValue: string;
}

/** Undo of `mergeGlossary`: keys it created and texts it changed. */
export interface GlossaryMergeUndo {
  created: string[];
  previous: { key: string; texts: Record<string, string> }[];
}

const AI_CONCURRENCY = 4;
const AI_CHUNK_MAX_STRINGS = 80;
const AI_CHUNK_MAX_CHARS = 6000;
const AI_MAX_UNIQUE_STRINGS = 10000;

function translationKey(widgetId: string, property: string, locale: string) {
  return `${widgetId}\u0000${property}\u0000${locale}`;
}

function memoryKey(locale: string, sourceValue: string) {
  return `${locale}\u0000${sourceValue}`;
}

/** Strings made only of placeholders, numbers and symbols need no translation. */
function hasWords(value: string) {
  let text = value;
  for (const token of placeholders(value)) text = text.split(token).join(' ');
  return /\p{L}/u.test(text);
}

function chunkStrings(texts: string[]) {
  const chunks: string[][] = [];
  let current: string[] = [];
  let chars = 0;
  for (const text of texts) {
    if (
      current.length > 0 &&
      (current.length >= AI_CHUNK_MAX_STRINGS ||
        chars + text.length > AI_CHUNK_MAX_CHARS)
    ) {
      chunks.push(current);
      current = [];
      chars = 0;
    }
    current.push(text);
    chars += text.length;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

async function runPool<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await worker(items[next++]);
    }),
  );
}

function parseAiChunk(content: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      content
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, ''),
    );
  } catch {
    throw new BadGatewayException('AI returned invalid translation JSON');
  }
  const record = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value);
  if (!record(parsed)) {
    throw new BadGatewayException('AI returned invalid translation JSON');
  }
  return record(parsed.translations) ? parsed.translations : parsed;
}

@Injectable()
export class ProjectLocalizationService {
  private readonly logger = new Logger(ProjectLocalizationService.name);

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

  async getGlossary(projectId: string) {
    await this.assertProject(projectId);
    const rows = await this.prisma.projectGlossaryTerm.findMany({
      where: { projectId },
      orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
    });
    return rows.map((row) => ({
      key: row.key,
      texts: row.texts as Record<string, string>,
    }));
  }

  /** Replaces the whole glossary; texts only for the project's languages. */
  async putGlossary(projectId: string, dto: PutGlossaryDto) {
    const keys = dto.terms.map((term) => term.key);
    if (new Set(keys).size !== keys.length)
      throw new BadRequestException('Glossary keys must be unique');

    await this.prisma.$transaction(async (tx) => {
      await tx.project.findUniqueOrThrow({ where: { id: projectId } });
      const locales = new Set(
        (
          await tx.projectLanguage.findMany({
            where: { projectId },
            select: { locale: true },
          })
        ).map((language) => language.locale),
      );
      const rows = dto.terms.map((term, sortOrder) => {
        const texts: Record<string, string> = {};
        for (const [locale, value] of Object.entries(term.texts)) {
          if (!locales.has(locale))
            throw new BadRequestException(
              `Glossary text for ${locale} needs a project language`,
            );
          if (
            typeof value !== 'string' ||
            value.length > GLOSSARY_TEXT_MAX_LENGTH
          )
            throw new BadRequestException(
              `Glossary text must be a string of at most ${GLOSSARY_TEXT_MAX_LENGTH} characters`,
            );
          const text = value.trim();
          if (text) texts[locale] = text;
        }
        return {
          projectId,
          key: term.key,
          texts: texts as Prisma.InputJsonObject,
          sortOrder,
        };
      });

      await tx.projectGlossaryTerm.deleteMany({ where: { projectId } });
      if (rows.length) await tx.projectGlossaryTerm.createMany({ data: rows });
    });
    return this.getGlossary(projectId);
  }

  /**
   * AI translation of glossary texts from the default language. Nothing is
   * stored: the editor puts the results in its unsaved rows.
   */
  async translateGlossary(projectId: string, dto: TranslateGlossaryDto) {
    await this.assertProject(projectId);
    const languages = await this.prisma.projectLanguage.findMany({
      where: { projectId },
    });
    const defaultLocale = languages.find(
      (language) => language.isDefault,
    )?.locale;
    if (!defaultLocale)
      throw new BadRequestException('The project has no default language');
    const known = new Set(languages.map((language) => language.locale));
    const targets = [...new Set(dto.targetLocales)].filter(
      (locale) => locale !== defaultLocale,
    );
    for (const locale of targets)
      if (!known.has(locale))
        throw new BadRequestException(`Unknown project language: ${locale}`);

    const sources = [
      ...new Set(dto.items.map((item) => item.source.trim()).filter(Boolean)),
    ];
    const jobs = targets.flatMap((locale) =>
      chunkStrings(sources).map((texts) => ({ locale, texts })),
    );
    const resolved = new Map<string, string>();
    const { model, lastError } = await this.runTranslationJobs(
      dto.model,
      defaultLocale,
      jobs,
      resolved,
      GLOSSARY_TEXT_MAX_LENGTH,
    );

    const items = dto.items.map((item) => ({
      key: item.key,
      texts: Object.fromEntries(
        targets.flatMap((locale) => {
          const value = resolved.get(memoryKey(locale, item.source.trim()));
          return value === undefined ? [] : [[locale, value.trim()]];
        }),
      ) as Record<string, string>,
    }));
    const translated = items.reduce(
      (sum, item) => sum + Object.keys(item.texts).length,
      0,
    );
    if (jobs.length > 0 && translated === 0)
      throw lastError instanceof Error
        ? lastError
        : new BadGatewayException('AI translation failed');
    return {
      items,
      translated,
      failed: dto.items.length * targets.length - translated,
      model,
    };
  }

  /**
   * Adds glossary terms and fills the empty texts of existing ones; texts
   * already in the glossary are never overwritten. Returns what
   * `revertGlossaryMerge` needs to undo it (designer agent proposals).
   */
  async mergeGlossary(
    projectId: string,
    terms: { key: string; texts: Record<string, string> }[],
  ): Promise<GlossaryMergeUndo> {
    return this.prisma.$transaction(async (tx) => {
      await tx.project.findUniqueOrThrow({ where: { id: projectId } });
      const locales = new Set(
        (
          await tx.projectLanguage.findMany({
            where: { projectId },
            select: { locale: true },
          })
        ).map((language) => language.locale),
      );
      const rows = await tx.projectGlossaryTerm.findMany({
        where: { projectId },
        select: { id: true, key: true, texts: true, sortOrder: true },
      });
      const byKey = new Map(rows.map((row) => [row.key, row]));
      const added = new Set(
        terms.map((term) => term.key).filter((key) => !byKey.has(key)),
      );
      if (rows.length + added.size > GLOSSARY_MAX_TERMS)
        throw new BadRequestException(
          `The glossary holds at most ${GLOSSARY_MAX_TERMS} terms`,
        );
      let sortOrder = Math.max(-1, ...rows.map((row) => row.sortOrder));
      const undo: GlossaryMergeUndo = { created: [], previous: [] };
      for (const term of terms) {
        if (!GLOSSARY_KEY_PATTERN.test(term.key))
          throw new BadRequestException(`Invalid glossary key: ${term.key}`);
        const row = byKey.get(term.key);
        const current = (row?.texts ?? {}) as Record<string, string>;
        const texts = { ...current };
        for (const [locale, value] of Object.entries(term.texts)) {
          const text = typeof value === 'string' ? value.trim() : '';
          if (
            !locales.has(locale) ||
            !text ||
            text.length > GLOSSARY_TEXT_MAX_LENGTH ||
            current[locale]?.trim()
          )
            continue;
          texts[locale] = text;
        }
        if (!row) {
          const created = await tx.projectGlossaryTerm.create({
            data: {
              projectId,
              key: term.key,
              texts: texts as Prisma.InputJsonObject,
              sortOrder: ++sortOrder,
            },
            select: { id: true, key: true, texts: true, sortOrder: true },
          });
          byKey.set(term.key, created);
          undo.created.push(term.key);
        } else if (JSON.stringify(texts) !== JSON.stringify(current)) {
          await tx.projectGlossaryTerm.update({
            where: { id: row.id },
            data: { texts: texts as Prisma.InputJsonObject },
          });
          if (!undo.created.includes(term.key))
            undo.previous.push({ key: term.key, texts: current });
          row.texts = texts;
        }
      }
      return undo;
    });
  }

  async revertGlossaryMerge(projectId: string, undo: GlossaryMergeUndo) {
    await this.prisma.$transaction(async (tx) => {
      if (undo.created.length)
        await tx.projectGlossaryTerm.deleteMany({
          where: { projectId, key: { in: undo.created } },
        });
      for (const item of undo.previous)
        await tx.projectGlossaryTerm.updateMany({
          where: { projectId, key: item.key },
          data: { texts: item.texts as Prisma.InputJsonObject },
        });
    });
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
    const startedAt = Date.now();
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
              translationKey(
                widget.id,
                translation.property,
                translation.locale,
              ),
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
            translationKey(widget.id, source.property, language.locale),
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
    if (candidates.length === 0)
      return { translated: 0, failed: 0, model: null };

    // 1. Resolve without AI: translation memory + strings with no words.
    const memory = this.buildTranslationMemory(snapshot.widgets);
    const resolved = new Map<string, string>();
    const pending = new Map<string, Set<string>>();
    for (const candidate of candidates) {
      const key = memoryKey(candidate.locale, candidate.sourceValue);
      if (resolved.has(key)) continue;
      const reused =
        memory.get(key) ??
        (hasWords(candidate.sourceValue) ? undefined : candidate.sourceValue);
      if (reused !== undefined) {
        resolved.set(key, reused);
        continue;
      }
      const set = pending.get(candidate.locale) ?? new Set<string>();
      set.add(candidate.sourceValue);
      pending.set(candidate.locale, set);
    }
    const reusedCount = resolved.size;

    // 2. Send only unique strings, split per locale and chunk, in parallel.
    const jobs = [...pending].flatMap(([locale, sources]) =>
      chunkStrings([...sources]).map((texts) => ({ locale, texts })),
    );
    const uniqueCount = jobs.reduce((sum, job) => sum + job.texts.length, 0);
    if (uniqueCount > AI_MAX_UNIQUE_STRINGS) {
      throw new BadRequestException(
        'Too many translations for one AI request; reduce target languages',
      );
    }
    const { model, lastError } = await this.runTranslationJobs(
      dto.model,
      defaultLanguage.locale,
      jobs,
      resolved,
      20000,
    );

    const rows = candidates.flatMap((candidate) => {
      const value = resolved.get(
        memoryKey(candidate.locale, candidate.sourceValue),
      );
      return value === undefined ? [] : [{ ...candidate, value }];
    });
    const failed = candidates.length - rows.length;
    if (rows.length === 0) {
      throw lastError instanceof Error
        ? lastError
        : new BadGatewayException('AI translation failed');
    }

    // 3. Persist with one read for the current state, no per-row lookups.
    let translated = 0;
    await this.prisma.$transaction(
      async (tx) => {
        const widgetIds = [...new Set(rows.map((item) => item.widgetId))];
        const widgets = await tx.widget.findMany({
          where: { id: { in: widgetIds }, screen: { projectId } },
          select: { id: true, config: true },
        });
        const widgetById = new Map(
          widgets.map((widget) => [widget.id, widget]),
        );
        const currentRows = await tx.widgetTranslation.findMany({
          where: {
            widgetId: { in: widgetIds },
            locale: { in: targetLanguages.map((item) => item.locale) },
          },
          select: {
            widgetId: true,
            property: true,
            locale: true,
            status: true,
          },
        });
        const currentStatus = new Map(
          currentRows.map((item) => [
            translationKey(item.widgetId, item.property, item.locale),
            item.status,
          ]),
        );
        for (const item of rows) {
          const currentSource = getStringAtPath(
            widgetById.get(item.widgetId)?.config,
            item.property,
          );
          // Source edited while translating: leave it for the next run.
          if (currentSource !== item.sourceValue) continue;
          if (
            currentStatus.get(
              translationKey(item.widgetId, item.property, item.locale),
            ) === TranslationStatus.MANUAL &&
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
              sourceValue: item.sourceValue,
              status: TranslationStatus.AI,
            },
            update: {
              value: item.value,
              sourceValue: item.sourceValue,
              status: TranslationStatus.AI,
            },
          });
          translated += 1;
        }
      },
      { maxWait: 10_000, timeout: 120_000 },
    );
    this.logger.log(
      `AI translate ${projectId}: ${candidates.length} fields, ${reusedCount} reused, ` +
        `${uniqueCount} unique sent in ${jobs.length} requests, ${failed} failed, ` +
        `${Date.now() - startedAt}ms`,
    );
    return { translated, failed, model };
  }

  /**
   * Sends translation jobs (one locale and chunk each) to AI, two attempts per
   * chunk; translations are stored in `resolved` by `memoryKey`.
   */
  private async runTranslationJobs(
    model: string | undefined,
    sourceLocale: string,
    jobs: Array<{ locale: string; texts: string[] }>,
    resolved: Map<string, string>,
    maxLength: number,
  ) {
    let usedModel: string | null = null;
    let lastError: unknown;
    await runPool(jobs, AI_CONCURRENCY, async (job) => {
      let remaining = job.texts;
      for (let attempt = 0; attempt < 2 && remaining.length > 0; attempt++) {
        try {
          const result = await this.gateway.complete(
            model,
            this.translationMessages(sourceLocale, job.locale, remaining),
            false,
            { maxTokens: 16000 },
          );
          usedModel ??= result.model;
          const values = parseAiChunk(result.content);
          remaining = remaining.filter((text, index) => {
            const value = values[String(index + 1)];
            if (
              typeof value !== 'string' ||
              !value.trim() ||
              value.length > maxLength ||
              !hasSamePlaceholders(text, value)
            ) {
              return true;
            }
            resolved.set(memoryKey(job.locale, text), value);
            return false;
          });
          if (remaining.length > 0) {
            lastError = new BadGatewayException(
              'AI returned incomplete or invalid translations',
            );
          }
        } catch (error) {
          // Wrong model/config will not succeed on retry.
          if (error instanceof BadRequestException) throw error;
          lastError = error;
        }
      }
    });
    return { model: usedModel, lastError };
  }

  private buildTranslationMemory(
    widgets: Array<{
      translations: Array<{
        locale: string;
        value: string;
        sourceValue: string;
        status: TranslationStatus;
      }>;
    }>,
  ) {
    const memory = new Map<string, string>();
    const manual = new Set<string>();
    for (const widget of widgets) {
      for (const item of widget.translations) {
        if (
          item.status !== TranslationStatus.MANUAL &&
          item.status !== TranslationStatus.AI
        ) {
          continue;
        }
        if (
          !item.value.trim() ||
          !hasSamePlaceholders(item.sourceValue, item.value)
        ) {
          continue;
        }
        const key = memoryKey(item.locale, item.sourceValue);
        // Human translations win over AI ones for the same source text.
        if (manual.has(key)) continue;
        memory.set(key, item.value);
        if (item.status === TranslationStatus.MANUAL) manual.add(key);
      }
    }
    return memory;
  }

  private translationMessages(
    sourceLocale: string,
    targetLocale: string,
    texts: string[],
  ) {
    return [
      {
        role: 'system',
        content:
          `Translate UI strings of an industrial SCADA/HMI application from ${sourceLocale} to ${targetLocale}. ` +
          'Input: {"strings":{"<id>":"<text>"}}. Return only JSON {"translations":{"<id>":"<translated text>"}} with every id. ' +
          'Preserve every placeholder token exactly ({{x}}, {x}, ${x}, %s, :name), keep numbers, units and tag/identifier names unchanged, keep it as short as the source.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          strings: Object.fromEntries(
            texts.map((text, index) => [String(index + 1), text]),
          ),
        }),
      },
    ];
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

  private async assertProject(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }
}
