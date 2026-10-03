/**
 * Text templates of TEXT widgets: `config.textTemplate` (document
 * `node.props.textTemplate`) = `{ version: 1, source, variables: [{ alias, tagId }] }`.
 * The designer parses and renders the source; the server only checks the shape
 * and collects the linked tags (read-only) for access and reference checks.
 */
// Same rule as `isUuid` in document.ts (not imported: document.ts imports this module).
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID_RE.test(value);

export const TEXT_TEMPLATE_MAX_SOURCE_LENGTH = 4000;
export const TEXT_TEMPLATE_MAX_VARIABLES = 50;
const ALIAS_RE = /^[A-Za-z_][A-Za-z0-9_]{0,59}$/;

export interface TextTemplateVariable {
  alias: string;
  tagId: string;
}

export interface TextTemplateConfig {
  version: 1;
  source: string;
  variables: TextTemplateVariable[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Problems of a stored template; empty when valid or absent. */
export function textTemplateProblems(value: unknown): string[] {
  if (value === undefined) return [];
  if (!isRecord(value)) return ['textTemplate must be an object'];
  const problems: string[] = [];
  const keys = Object.keys(value).filter(
    (key) => !['version', 'source', 'variables'].includes(key),
  );
  if (keys.length)
    problems.push(`textTemplate has unknown fields: ${keys.join(', ')}`);
  if (value.version !== 1) problems.push('textTemplate.version must be 1');
  if (typeof value.source !== 'string')
    problems.push('textTemplate.source must be a string');
  else if (value.source.length > TEXT_TEMPLATE_MAX_SOURCE_LENGTH)
    problems.push(
      `textTemplate.source must be at most ${TEXT_TEMPLATE_MAX_SOURCE_LENGTH} characters`,
    );
  if (!Array.isArray(value.variables)) {
    problems.push('textTemplate.variables must be an array');
    return problems;
  }
  if (value.variables.length > TEXT_TEMPLATE_MAX_VARIABLES)
    problems.push(
      `textTemplate.variables must have at most ${TEXT_TEMPLATE_MAX_VARIABLES} items`,
    );
  const aliases = new Set<string>();
  value.variables.forEach((variable, index) => {
    if (!isRecord(variable)) {
      problems.push(`textTemplate.variables.${index} must be an object`);
      return;
    }
    const { alias, tagId } = variable;
    if (typeof alias !== 'string' || !ALIAS_RE.test(alias))
      problems.push(`textTemplate.variables.${index}.alias is invalid`);
    else if (aliases.has(alias))
      problems.push(`textTemplate.variables has a duplicate alias: ${alias}`);
    else aliases.add(alias);
    if (!isUuid(tagId))
      problems.push(`textTemplate.variables.${index}.tagId must be a UUID`);
    const extra = Object.keys(variable).filter(
      (key) => key !== 'alias' && key !== 'tagId',
    );
    if (extra.length)
      problems.push(
        `textTemplate.variables.${index} has unknown fields: ${extra.join(', ')}`,
      );
  });
  return problems;
}

/**
 * Tags linked by the template in `props` (widget config / node props). Lenient:
 * any UUID `tagId` of a variable counts, so access lists never miss a tag that
 * the designer may read. Linked-but-unused aliases are included on purpose:
 * the server does not parse the source, and they are still project tags.
 */
export function textTemplateTagIds(props: unknown): string[] {
  if (!isRecord(props)) return [];
  const template = props.textTemplate;
  if (!isRecord(template) || !Array.isArray(template.variables)) return [];
  const ids = new Set<string>();
  for (const variable of template.variables) {
    if (isRecord(variable) && isUuid(variable.tagId)) ids.add(variable.tagId);
  }
  return [...ids];
}
