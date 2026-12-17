/**
 * Config checks of the SCADA events and actions (normalizeAction /
 * assertActionReferences in widget-actions.ts): PRESS/RELEASE/WHILE_PRESSED/KEY,
 * alarm and connection screen events, ACK_ALARMS, NOTIFY, SET_LANGUAGE and
 * the WRITE_TAG bit modes.
 */
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  alarmIdsOf,
  alarmIdsProblem,
  focus3dProblem,
  isBitWriteMode,
  isNonIntegerDataType,
  isUuid,
  keyProblem,
  localeProblem,
  MAX_REPEAT_INTERVAL_MS,
  MIN_REPEAT_INTERVAL_MS,
  notifyConfig,
  notifyProblem,
  writeModeProblem,
} from '../../hmi-core';

const ALARM_EVENTS = new Set(['ALARM_RAISED', 'ALARM_CLEARED']);

function fail(label: string, problem: string | undefined) {
  if (problem) throw new BadRequestException(`${label}: ${problem}`);
}

/** Validates and normalizes (in place) the config of the new events/actions. */
export function normalizeScadaConfig(
  event: string,
  action: string,
  config: Record<string, unknown>,
  label: string,
) {
  if (action === 'WRITE_TAG') fail(label, writeModeProblem(config));
  if (action === 'ACK_ALARMS' || ALARM_EVENTS.has(event)) {
    fail(label, alarmIdsProblem(config.alarmIds));
    const alarmIds = alarmIdsOf(config.alarmIds);
    if (alarmIds) config.alarmIds = alarmIds;
    else delete config.alarmIds;
  }
  if (action === 'NOTIFY') {
    fail(label, notifyProblem(config));
    Object.assign(config, notifyConfig(config));
  }
  if (action === 'SET_LANGUAGE') fail(label, localeProblem(config.locale));
  if (action === 'FOCUS_3D') {
    fail(label, focus3dProblem(config));
    if (typeof config.partKey === 'string') {
      const trimmed = config.partKey.trim();
      if (trimmed) config.partKey = trimmed;
      else delete config.partKey;
    } else if (config.partKey === null) delete config.partKey;
    if (config.view === null) delete config.view;
    if (config.distance === null) delete config.distance;
    if (config.duration === null) delete config.duration;
  }
  if (event === 'KEY') fail(label, keyProblem(config));
  if (event === 'WHILE_PRESSED') {
    const interval = config.intervalMs;
    if (
      typeof interval !== 'number' ||
      !Number.isInteger(interval) ||
      interval < MIN_REPEAT_INTERVAL_MS ||
      interval > MAX_REPEAT_INTERVAL_MS
    )
      fail(
        label,
        `WHILE_PRESSED needs config.intervalMs (an integer between ${MIN_REPEAT_INTERVAL_MS} and ${MAX_REPEAT_INTERVAL_MS})`,
      );
  }
}

type Db = Pick<Prisma.TransactionClient, 'tag' | 'projectLanguage'>;

interface ScadaAction {
  action: string;
  target: string | null;
  config: Record<string, unknown>;
  label: string;
}

/**
 * SET_LANGUAGE locales are languages of the project (when it has any), and
 * WRITE_TAG bit modes target tags whose data type can hold an integer (tags
 * not found are left to the other checks).
 */
export async function assertScadaReferences(
  db: Db,
  projectId: string,
  actions: readonly ScadaAction[],
) {
  const languageActions = actions.filter(
    (action) => action.action === 'SET_LANGUAGE',
  );
  if (languageActions.length) {
    const languages = await db.projectLanguage.findMany({
      where: { projectId },
      select: { locale: true },
    });
    const locales = new Set(
      languages.map((language) => language.locale.toLowerCase()),
    );
    for (const action of languageActions)
      if (
        locales.size &&
        !locales.has(String(action.config.locale).toLowerCase())
      )
        throw new BadRequestException(
          `${action.label}: locale "${String(action.config.locale)}" is not a language of this project`,
        );
  }

  const bitActions = actions.filter(
    (action) =>
      action.action === 'WRITE_TAG' &&
      isUuid(action.target) &&
      isBitWriteMode(action.config.mode),
  );
  if (!bitActions.length) return;
  const tags = await db.tag.findMany({
    where: {
      id: { in: [...new Set(bitActions.map((action) => action.target!))] },
      projectId,
    },
    select: { id: true, name: true, dataType: true },
  });
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  for (const action of bitActions) {
    const tag = byId.get(action.target!);
    if (tag && isNonIntegerDataType(tag.dataType))
      throw new BadRequestException(
        `${action.label}: write mode "${String(action.config.mode)}" needs an integer tag; "${tag.name}" is ${tag.dataType}`,
      );
  }
}
