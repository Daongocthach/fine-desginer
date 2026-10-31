/** Project glossary (ProjectLocalizationService): terms, AI translation of terms and merges. */
import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  chunkStrings,
  memoryKey,
  ProjectTranslator,
} from './project-translator';
import {
  GLOSSARY_TEXT_MAX_LENGTH,
  GLOSSARY_MAX_TERMS,
  GLOSSARY_KEY_PATTERN,
} from '../../common/localization/widget-localization';
import {
  PutGlossaryDto,
  TranslateGlossaryDto,
} from './dto/project-localization.dto';

/** Undo of `mergeGlossary`: keys it created and texts it changed. */
export interface GlossaryMergeUndo {
  created: string[];
  previous: { key: string; texts: Record<string, string> }[];
}

export class ProjectGlossary {
  constructor(
    private readonly prisma: PrismaService,
    private readonly translator: ProjectTranslator,
    private readonly assertProject: (projectId: string) => Promise<void>,
  ) {}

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
    const { model, lastError } = await this.translator.runTranslationJobs(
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
}
