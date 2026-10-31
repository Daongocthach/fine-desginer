import {
  BUILTIN_COMPONENTS,
  checkComponentRender,
  checkUrl,
  compileComponent,
  compileTemplate,
  evaluateSource,
  instantiateTemplate,
  parseCss,
  parseExpression,
  scopeClassFor,
  scopeCss,
  validateComponentSource,
  type ComponentManifest,
  type TemplateComponentSource,
  type VNode,
} from './index';

const manifest: ComponentManifest = {
  props: {
    label: { type: 'string', default: 'A' },
    running: { type: 'boolean', default: false, bindable: true },
    level: { type: 'number', default: 0, bindable: true },
  },
  events: [{ name: 'click' }],
  size: { width: 100, height: 100 },
};

function errors(source: string) {
  return compileTemplate(source, { manifest }).issues.filter(
    (issue) => issue.severity === 'error',
  );
}

function findAll(
  nodes: VNode[],
  predicate: (
    node: Exclude<VNode, string | { slot: string } | { primitive: string }>,
  ) => boolean,
) {
  const found: Array<
    Exclude<VNode, string | { slot: string } | { primitive: string }>
  > = [];
  const visit = (node: VNode) => {
    if (typeof node === 'string' || 'slot' in node || 'primitive' in node)
      return;
    if (predicate(node)) found.push(node);
    node.children.forEach(visit);
  };
  nodes.forEach(visit);
  return found;
}

describe('expressions', () => {
  it('evaluates arithmetic, comparisons and allow-listed functions', () => {
    expect(evaluateSource('1 + 2 * 3', {})).toBe(7);
    expect(
      evaluateSource("props.a > 2 ? 'hi' : 'lo'", { props: { a: 3 } }),
    ).toBe('hi');
    expect(evaluateSource('format(12.345, 1, "bar")', {})).toBe('12.3 bar');
    expect(evaluateSource('pct(5, 0, 10)', {})).toBe(50);
    expect(evaluateSource('props.missing.deep ?? 4', { props: {} })).toBe(4);
  });

  it('rejects prototype access, unknown functions and method calls', () => {
    expect(() => parseExpression('props.constructor')).toThrow();
    expect(() => parseExpression("props['__proto__']")).toThrow();
    expect(() => parseExpression('alert(1)')).toThrow(/Unknown function/);
    expect(() => parseExpression('props.label.toString()')).toThrow(
      /allow-listed/,
    );
    expect(() => parseExpression('a = 1')).toThrow();
    expect(
      evaluateSource('props[k]', { props: {}, k: '__proto__' }),
    ).toBeUndefined();
  });
});

describe('template validation', () => {
  it('accepts valid markup with directives', () => {
    expect(
      errors(
        '<div class="a" fd-event="click" fd-class-on="props.running">{{ props.label }}</div>',
      ),
    ).toEqual([]);
  });

  it.each([
    ['<script>alert(1)</script>', /Scripts are not allowed/],
    ['<div onclick="x()">a</div>', /Event handler/],
    ['<img src="javascript:alert(1)" alt=""/>', /asset policy/],
    ['<img src="https://evil.example/x.png" alt=""/>', /asset policy/],
    ['<svg><use href="https://evil.example/s.svg#a"/></svg>', /asset policy/],
    ['<svg><foreignObject></foreignObject></svg>', /foreignObject/],
    ['<svg><animate attributeName="href" to="javascript:x"/></svg>', /SMIL/],
    ['<iframe src="/uploads/a"></iframe>', /frames/],
    ['<div style="position:fixed">a</div>', /fixed/],
    ['<div>{{ window.location }}</div>', /Unknown variable/],
    ['<div>{{ props.nope }}</div>', /not declared/],
    ['<div fd-event="drag">a</div>', /not declared/],
    ['<div class="{{ props.label }}">a</div>', /cannot contain/],
    ['<div>unclosed', /not closed/],
    ['<div a=b>x</div>', /quoted/],
    ['<!DOCTYPE html><div/>', /not allowed/],
    [
      '<div style="background:url(https://x.test/a.png)">a</div>',
      /asset policy/,
    ],
  ])('rejects %s', (source, message) => {
    const found = errors(source);
    expect(found.length).toBeGreaterThan(0);
    expect(found.map((issue) => issue.message).join('\n')).toMatch(message);
  });

  it('limits size and nesting', () => {
    const deep = `${'<div>'.repeat(40)}x${'</div>'.repeat(40)}`;
    expect(
      errors(deep).some((issue) => /nested deeper/.test(issue.message)),
    ).toBe(true);
    expect(errors(`<div>${'a'.repeat(70 * 1024)}</div>`)[0].message).toMatch(
      /exceeds/,
    );
  });
});

describe('instantiation', () => {
  const source = `<svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0"/></linearGradient><clipPath id="c"><rect width="5" height="5"/></clipPath></defs>
<rect id="r" fill="url(#g)" clip-path="url(#c)" width="10" height="10"/><use href="#r"/></svg>
<div fd-class-on="props.running" fd-style-width="concat(props.level, '%')" fd-if="props.level &gt; 1">{{ props.label }}</div>`;

  it('scopes template ids per instance and rewrites references', () => {
    const compiled = compileTemplate(source, { manifest });
    expect(
      compiled.issues.filter((issue) => issue.severity === 'error'),
    ).toEqual([]);
    const scope = {
      props: { label: 'P1', running: true, level: 50 },
      quality: {},
      size: { width: 10, height: 10 },
    };
    const first = instantiateTemplate(compiled, {
      scope,
      domScope: 'n1',
    }).nodes;
    const second = instantiateTemplate(compiled, {
      scope,
      domScope: 'n2',
    }).nodes;
    const ids = (nodes: VNode[]) =>
      findAll(nodes, (node) => Boolean(node.attrs.id)).map(
        (node) => node.attrs.id,
      );
    expect(ids(first)).toEqual(['n1-g', 'n1-c', 'n1-r']);
    expect(ids(second)).toEqual(['n2-g', 'n2-c', 'n2-r']);
    const rect = findAll(first, (node) => node.attrs.id === 'n1-r')[0];
    expect(rect.attrs.fill).toBe('url(#n1-g)');
    expect(rect.attrs['clip-path']).toBe('url(#n1-c)');
    expect(findAll(first, (node) => node.tag === 'use')[0].attrs.href).toBe(
      '#n1-r',
    );
    const div = findAll(first, (node) => node.tag === 'div')[0];
    expect(div.className).toBe('on');
    expect(div.style).toEqual({ width: '50%' });
    expect(div.children).toEqual(['P1']);
  });

  it('drops dynamic values outside the policy at render time', () => {
    const compiled = compileTemplate(
      '<img src="{{ props.label }}" alt="x"/><div fd-style-background="props.label">a</div>',
      { manifest },
    );
    const result = instantiateTemplate(compiled, {
      scope: {
        props: { label: 'javascript:alert(1)' },
        quality: {},
        size: { width: 1, height: 1 },
      },
      domScope: 's',
    });
    const img = findAll(result.nodes, (node) => node.tag === 'img')[0];
    expect(img.attrs.src).toBeUndefined();
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('resolves asset urls through the asset map only', () => {
    const asset = 'asset:11111111-1111-4111-8111-111111111111';
    const compiled = compileTemplate(`<img src="${asset}" alt="x"/>`, {
      manifest,
    });
    const withMap = instantiateTemplate(compiled, {
      scope: { props: {}, quality: {}, size: { width: 1, height: 1 } },
      domScope: 's',
      assetUrls: {
        '11111111-1111-4111-8111-111111111111': '/uploads/projects/p/a.webp',
      },
    });
    expect(
      findAll(withMap.nodes, (node) => node.tag === 'img')[0].attrs.src,
    ).toBe('/uploads/projects/p/a.webp');
  });
});

describe('css', () => {
  it('scopes selectors and keyframes to the definition', () => {
    const parsed = parseCss(
      ':host{display:block} .a:hover, svg > rect{fill:red} @keyframes spin{from{opacity:0}to{opacity:1}} .b{animation:spin 1s linear}',
    );
    expect(parsed.issues).toEqual([]);
    const css = scopeCss(parsed.statements, 'fdc-x');
    expect(css).toContain('.fdc-x{display:block}');
    expect(css).toContain('.fdc-x .a:hover,.fdc-x svg > rect{fill:red}');
    expect(css).toContain('@keyframes fdc-x-spin');
    expect(css).toContain('animation:fdc-x-spin 1s linear');
  });

  it.each([
    ['@import url(/uploads/a.css);', /not allowed|Unexpected/],
    ['body{color:red}', /not allowed/],
    ['.a{behavior:url(x.htc)}', /not allowed/],
    ['.a{background:url(https://evil.test/a.png)}', /asset policy/],
    ['.a{fill:url(#grad)}', /url\(#id\)/],
    ['.a{position:fixed}', /fixed/],
    ['#id{color:red}', /ID selectors/],
    ['.a{color:red\\;}', /Backslash/],
    ['@media (min-width:1px){.a{color:red}}', /not allowed/],
    ['.a{width:expression(alert(1))}', /not allowed/],
  ])('rejects %s', (css, message) => {
    const issues = parseCss(css).issues;
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.map((issue) => issue.message).join('\n')).toMatch(message);
  });

  it('gives each definition version its own scope class', () => {
    expect(scopeClassFor('a', 1)).not.toBe(scopeClassFor('a', 2));
    expect(scopeClassFor('a', 1)).toBe(scopeClassFor('a', 1));
  });
});

describe('url policy', () => {
  it('allows only assets, uploads, fragments and raster data urls', () => {
    expect(checkUrl('/uploads/screens/a/b.webp').ok).toBe(true);
    expect(checkUrl('/uploads/../etc/passwd').ok).toBe(false);
    expect(checkUrl('//evil.test/a').ok).toBe(false);
    expect(checkUrl('data:image/svg+xml;base64,PHN2Zz4=').ok).toBe(false);
    expect(checkUrl('data:image/png;base64,iVBORw0KGgo=').ok).toBe(true);
    expect(checkUrl(' java\tscript:alert(1)').ok).toBe(false);
  });
});

describe('built-in catalog', () => {
  it.each(
    BUILTIN_COMPONENTS.filter((record) => record.source.kind !== 'native').map(
      (record) => [record.definitionId, record],
    ),
  )('%s validates and renders all states', (_id, record) => {
    const issues = validateComponentSource(record.source).filter(
      (issue) => issue.severity === 'error',
    );
    expect(issues).toEqual([]);
    for (const state of checkComponentRender(record.source))
      expect(state).toMatchObject({ ok: true });
    const compiled = compileComponent(
      record.definitionId,
      record.version,
      record.source,
    );
    expect(
      compiled.issues.filter((issue) => issue.severity === 'error'),
    ).toEqual([]);
  });

  it('rejects user-provided native components', () => {
    const issues = validateComponentSource({
      kind: 'native',
      nativeType: 'TEXT',
      manifest,
    });
    expect(
      issues.some((issue) => /provided by the application/.test(issue.message)),
    ).toBe(true);
  });

  it('reports render problems of AI-style widgets in edge states', () => {
    const source: TemplateComponentSource = {
      kind: 'template',
      manifest,
      template: '<img src="{{ props.label }}" alt="x"/>',
      css: '',
    };
    const states = checkComponentRender(source);
    expect(states.find((state) => state.name === 'default')).toMatchObject({
      ok: false,
    });
  });
});
