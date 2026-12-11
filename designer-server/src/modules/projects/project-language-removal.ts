/** Removes project languages left out of ProjectLocalizationService.putLanguages. */
import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export const LANGUAGE_IN_USE = 'LANGUAGE_IN_USE';

export interface LanguageUsage {
  locale: string;
  screenName: string | null;
  widgetName: string | null;
  event: string;
}

/**
 * SET_LANGUAGE actions (widget actions and screen event handlers) that switch
 * to one of `locales`: once the language is gone, saving them is refused.
 */
export async function languageUsages(
  tx: Prisma.TransactionClient,
  projectId: string,
  locales: readonly string[],
): Promise<LanguageUsage[]> {
  const wanted = new Set(locales.map((locale) => locale.toLowerCase()));
  const localeOf = (config: unknown) => {
    const value =
      config && typeof config === 'object'
        ? (config as Record<string, unknown>).locale
        : undefined;
    return typeof value === 'string' && wanted.has(value.toLowerCase())
      ? value
      : null;
  };
  const [widgetActions, handlers] = await Promise.all([
    tx.widgetAction.findMany({
      where: { action: 'SET_LANGUAGE', widget: { screen: { projectId } } },
      select: {
        event: true,
        config: true,
        widget: { select: { name: true, screen: { select: { name: true } } } },
      },
    }),
    tx.eventHandler.findMany({
      where: { projectId, action: 'SET_LANGUAGE' },
      select: { event: true, config: true, screen: { select: { name: true } } },
    }),
  ]);
  const usages: LanguageUsage[] = [];
  for (const row of widgetActions) {
    const locale = localeOf(row.config);
    if (locale)
      usages.push({
        locale,
        screenName: row.widget.screen.name,
        widgetName: row.widget.name,
        event: row.event,
      });
  }
  for (const row of handlers) {
    const locale = localeOf(row.config);
    if (locale)
      usages.push({
        locale,
        screenName: row.screen?.name ?? null,
        widgetName: null,
        event: row.event,
      });
  }
  return usages;
}

/**
 * Deletes the languages with their widget translations (cascade) and their
 * glossary texts. Refused while a SET_LANGUAGE action still switches to one.
 */
export async function removeProjectLanguages(
  tx: Prisma.TransactionClient,
  projectId: string,
  locales: readonly string[],
) {
  if (!locales.length) return;
  const usages = await languageUsages(tx, projectId, locales);
  if (usages.length)
    throw new ConflictException({
      message: `Language ${[...new Set(usages.map((usage) => usage.locale))].join(', ')} is still used by SET_LANGUAGE actions`,
      code: LANGUAGE_IN_USE,
      usages,
    });
  await tx.projectLanguage.deleteMany({
    where: { projectId, locale: { in: [...locales] } },
  });
  for (const locale of locales)
    await tx.$executeRaw`
      UPDATE project_glossary_terms SET texts = texts - ${locale}::text
      WHERE project_id = ${projectId}::uuid AND jsonb_exists(texts, ${locale}::text)`;
}
