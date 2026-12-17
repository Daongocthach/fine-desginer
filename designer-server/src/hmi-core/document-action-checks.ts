/** Per-type config checks of document actions (checkActions in document-node-checks.ts). */
import {
  alarmIdsProblem,
  focus3dProblem,
  localeProblem,
  notifyProblem,
  writeModeProblem,
} from './action-config-rules';
import type { ActionType, Issue, NodeAction } from './types';

export const DOCUMENT_ACTION_TYPES: readonly ActionType[] = [
  'navigate',
  'openPopup',
  'closePopup',
  'writeTag',
  'ackAlarms',
  'notify',
  'setLanguage',
  'focus3d',
];

/** Config problems of one action (its type is known). */
export function checkActionConfig(
  action: NodeAction,
  path: string,
  issues: Issue[],
) {
  const config = (action.config ?? {}) as Record<string, unknown>;
  const error = (message: string | undefined) => {
    if (message) issues.push({ path, message, severity: 'error' });
  };
  if (action.type === 'writeTag') {
    const problem = writeModeProblem(config);
    if (problem) error(`Invalid write mode: ${problem}`);
    if (
      (config.mode ?? 'set') === 'set' &&
      (config.value === undefined || config.value === null)
    )
      error('Write "set" needs a value');
  }
  if (action.type === 'ackAlarms') error(alarmIdsProblem(config.alarmIds));
  if (action.type === 'notify') error(notifyProblem(config));
  if (action.type === 'setLanguage') error(localeProblem(config.locale));
  if (action.type === 'focus3d') error(focus3dProblem(config));
}
