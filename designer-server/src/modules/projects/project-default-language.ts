/** Makes another language the default one (ProjectLocalizationService.putLanguages). */
import { BadRequestException } from '@nestjs/common';
import { Prisma, TranslationStatus } from '@prisma/client';
import { DocumentsService } from '../hmi/documents.service';
import {
  extractTranslatableValues,
  setValueAtPath,
} from '../../common/localization/widget-localization';

export async function promoteDefaultLanguage(
  documents: DocumentsService | undefined,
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
    await documents?.applySourceTexts(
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
