/** Model id patterns (`*` matches any text) used to describe 9Router models. */

/**
 * Model families that read images. 9Router often omits `capabilities.vision`,
 * so models it does not describe are matched against these id patterns
 * (`*` matches any text). `AI_VISION_MODELS` replaces the list.
 */
export const DEFAULT_VISION_MODEL_PATTERNS = [
  '*claude-*',
  '*gpt-4o*',
  '*gpt-4.1*',
  '*gpt-5*',
  '*gemini*',
];

export function visionModelMatcher(patterns: readonly string[]) {
  const expressions = patterns.map(
    (pattern) =>
      new RegExp(
        `^${pattern
          .split('*')
          .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
          .join('.*')}$`,
        'i',
      ),
  );
  return (modelId: string) =>
    expressions.some((expression) => expression.test(modelId));
}
