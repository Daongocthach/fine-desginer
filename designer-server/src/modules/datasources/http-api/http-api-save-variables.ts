import { HttpException } from '@nestjs/common';
import type { TagValueConsumer } from '../dto/read-tag-values.dto';
import type { TagWriteService } from '../tag-write.service';
import { readJsonPath } from './http-api-json-path';
import type { HttpApiSaveVariable } from './http-api.config';

/** Outcome of one saveToVariables line that wrote or failed to write. */
export type HttpApiSavedVariable = {
  variable: string;
  ok: boolean;
  error?: string;
};

function writeError(error: unknown): string {
  return error instanceof HttpException ? error.message : 'write failed';
}

/**
 * Writes the values found at each path of a JSON answer into internal
 * variables. A path that is not in the answer is skipped silently; a write
 * that fails (unknown variable, wrong type) is reported in the result.
 */
export async function saveToVariables(
  writer: Pick<TagWriteService, 'writeVariable'>,
  projectId: string,
  rules: HttpApiSaveVariable[],
  consumer: TagValueConsumer,
  json: unknown,
): Promise<HttpApiSavedVariable[]> {
  const saved: HttpApiSavedVariable[] = [];
  for (const rule of rules) {
    const value = readJsonPath(json, rule.path);
    if (value === undefined) continue;
    try {
      await writer.writeVariable(
        projectId,
        { name: rule.variable, value, consumer },
        undefined,
        { source: 'http-api' },
      );
      saved.push({ variable: rule.variable, ok: true });
    } catch (error) {
      saved.push({
        variable: rule.variable,
        ok: false,
        error: writeError(error),
      });
    }
  }
  return saved;
}
