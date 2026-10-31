/** AI translation of project strings (ProjectLocalizationService): chunking, translation memory and AI jobs. */
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { TranslationStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AgentGatewayService } from '../designer-agent/agent-gateway.service';
import {
  placeholders,
  normalizeLocale,
  extractTranslatableValues,
  getStringAtPath,
  hasSamePlaceholders,
} from '../../common/localization/widget-localization';
import { AiTranslateDto } from './dto/project-localization.dto';

interface TranslationCandidate {
  widgetId: string;
  property: string;
  locale: string;
  sourceValue: string;
}

const AI_CONCURRENCY = 4;

const AI_CHUNK_MAX_STRINGS = 80;

const AI_CHUNK_MAX_CHARS = 6000;

const AI_MAX_UNIQUE_STRINGS = 10000;

function translationKey(widgetId: string, property: string, locale: string) {
  return `${widgetId}\u0000${property}\u0000${locale}`;
}

export function memoryKey(locale: string, sourceValue: string) {
  return `${locale}\u0000${sourceValue}`;
}

/** Strings made only of placeholders, numbers and symbols need no translation. */
function hasWords(value: string) {
  let text = value;
  for (const token of placeholders(value)) text = text.split(token).join(' ');
  return /\p{L}/u.test(text);
}

export function chunkStrings(texts: string[]) {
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

export class ProjectTranslator {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AgentGatewayService,
    private readonly logger: Logger,
  ) {}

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
  async runTranslationJobs(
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
}
