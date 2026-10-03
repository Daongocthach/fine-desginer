import {
  extractTranslatableValues,
  isTranslatableProperty,
} from '../common/localization/widget-localization';
import { collectReadTagIds, collectReferences } from './document';
import { convertLegacyScreen, type LegacyWidget } from './legacy-converter';
import {
  TEXT_TEMPLATE_MAX_SOURCE_LENGTH,
  textTemplateProblems,
  textTemplateTagIds,
} from './text-template';

const TAG_A = '00000000-0000-4000-8000-0000000000c1';
const TAG_B = '00000000-0000-4000-8000-0000000000c2';

const template = {
  version: 1,
  source: '{{a | fixed:1}} / {{b}}',
  variables: [
    { alias: 'a', tagId: TAG_A },
    { alias: 'b', tagId: TAG_B },
  ],
};

function textWidget(id: string, config: Record<string, unknown>) {
  return {
    id,
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    config,
    bindings: [],
    actions: [],
  };
}

describe('text template validation', () => {
  it('accepts a valid template and no template', () => {
    expect(textTemplateProblems(template)).toEqual([]);
    expect(textTemplateProblems(undefined)).toEqual([]);
  });

  it('reports malformed shapes', () => {
    expect(textTemplateProblems('x')).toEqual([
      'textTemplate must be an object',
    ]);
    expect(
      textTemplateProblems({ version: 2, source: 1, variables: {}, x: 1 }),
    ).toEqual([
      'textTemplate has unknown fields: x',
      'textTemplate.version must be 1',
      'textTemplate.source must be a string',
      'textTemplate.variables must be an array',
    ]);
    expect(
      textTemplateProblems({
        version: 1,
        source: 'x'.repeat(TEXT_TEMPLATE_MAX_SOURCE_LENGTH + 1),
        variables: [
          { alias: 'a', tagId: TAG_A },
          { alias: 'a', tagId: TAG_B },
          { alias: '9', tagId: 'nope', extra: true },
        ],
      }),
    ).toEqual([
      `textTemplate.source must be at most ${TEXT_TEMPLATE_MAX_SOURCE_LENGTH} characters`,
      'textTemplate.variables has a duplicate alias: a',
      'textTemplate.variables.2.alias is invalid',
      'textTemplate.variables.2.tagId must be a UUID',
      'textTemplate.variables.2 has unknown fields: extra',
    ]);
  });

  it('collects linked tag ids leniently', () => {
    expect(textTemplateTagIds({ textTemplate: template })).toEqual([
      TAG_A,
      TAG_B,
    ]);
    expect(textTemplateTagIds({ textTemplate: { variables: 'x' } })).toEqual(
      [],
    );
    expect(textTemplateTagIds(undefined)).toEqual([]);
  });
});

describe('text template references', () => {
  const { document } = convertLegacyScreen(
    { id: 'screen', width: 800, height: 600 },
    [
      textWidget('00000000-0000-4000-8000-0000000000d1', {
        textTemplate: template,
      }) as unknown as LegacyWidget,
    ],
  );

  it('are read references of the converted document, never writable', () => {
    const references = collectReferences(document.nodes);
    expect(references.tagIds.sort()).toEqual([TAG_A, TAG_B]);
    expect(references.writableTagIds).toEqual([]);
    expect(collectReadTagIds(document.nodes)).toEqual([TAG_A, TAG_B]);
  });
});

describe('text template localization', () => {
  it('translates the template source only, not other `source` keys', () => {
    expect(
      extractTranslatableValues({
        textTemplate: template,
        source: 'Alarm source',
      }),
    ).toEqual([{ property: 'textTemplate.source', value: template.source }]);
    expect(isTranslatableProperty('textTemplate.source')).toBe(true);
    expect(isTranslatableProperty('source')).toBe(false);
  });
});
