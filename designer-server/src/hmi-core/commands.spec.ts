import {
  applyTransaction,
  assessRisk,
  createDocument,
  createResolver,
  rebaseOperations,
  TransactionError,
  validateDocument,
  type DocNode,
  type Operation,
  type ScreenDocument,
} from './index';

const TAG = '11111111-1111-4111-8111-111111111111';
const resolver = createResolver();
let counter = 0;
const ctx = { resolver, newId: () => `gen-${++counter}` };

function pump(
  id: string,
  x: number,
  y: number,
  extra: Partial<DocNode> = {},
): DocNode {
  return {
    id,
    name: id,
    type: 'component',
    component: { id: 'builtin:pump', version: 1 },
    placement: { kind: 'free', x, y },
    size: {
      width: { mode: 'fixed', value: 100 },
      height: { mode: 'fixed', value: 120 },
    },
    props: { label: id },
    ...extra,
  };
}

function frame(id: string, layout: DocNode['layout'], x = 0, y = 0): DocNode {
  return {
    id,
    name: id,
    type: 'container',
    layout,
    children: [],
    placement: { kind: 'free', x, y },
    size: {
      width: { mode: 'fixed', value: 600 },
      height: { mode: 'fixed', value: 400 },
    },
  };
}

function insert(parentId: string, node: DocNode, index?: number): Operation {
  return {
    op: 'insert',
    parentId,
    index,
    rootId: node.id,
    nodes: { [node.id]: node },
  };
}

function base(): ScreenDocument {
  const doc = createDocument({ width: 1920, height: 1080 }, 'root');
  return applyTransaction(
    doc,
    [
      insert('root', frame('canvas', { mode: 'free' }, 100, 50)),
      insert(
        'canvas',
        pump('p1', 10, 20, {
          bindings: { running: { tagId: TAG, mode: 'read' } },
        }),
      ),
      insert('canvas', pump('p2', 200, 20)),
      insert(
        'root',
        frame('row', { mode: 'flex', direction: 'row', gap: 8 }, 0, 600),
      ),
      insert(
        'root',
        frame(
          'grid',
          { mode: 'grid', columns: ['1fr', '1fr'], rows: ['1fr', '1fr'] },
          800,
          600,
        ),
      ),
    ],
    ctx,
  ).doc;
}

describe('applyTransaction', () => {
  it('builds a valid document and keeps unchanged nodes by identity', () => {
    const doc = base();
    expect(
      validateDocument(doc, { resolver }).filter(
        (issue) => issue.severity === 'error',
      ),
    ).toEqual([]);
    const next = applyTransaction(
      doc,
      [{ op: 'update', nodeId: 'p2', set: { 'props.label': 'P-2' } }],
      ctx,
    ).doc;
    expect(next.nodes.p1).toBe(doc.nodes.p1);
    expect(next.nodes.p2.props?.label).toBe('P-2');
    expect(doc.nodes.p2.props?.label).toBe('p2');
  });

  it('is atomic: a failing operation leaves the document untouched', () => {
    const doc = base();
    expect(() =>
      applyTransaction(
        doc,
        [
          { op: 'update', nodeId: 'p1', set: { name: 'renamed' } },
          { op: 'remove', nodeId: 'missing' },
        ],
        ctx,
      ),
    ).toThrow(TransactionError);
    expect(doc.nodes.p1.name).toBe('p1');
  });

  it('rejects invalid results (undeclared bindings, cycles)', () => {
    const doc = base();
    expect(() =>
      applyTransaction(
        doc,
        [
          {
            op: 'bind',
            nodeId: 'p1',
            target: 'nope',
            binding: { tagId: TAG, mode: 'read' },
          },
        ],
        ctx,
      ),
    ).toThrow(/not declared/);
    expect(() =>
      applyTransaction(
        doc,
        [{ op: 'move', nodeId: 'canvas', parentId: 'canvas' }],
        ctx,
      ),
    ).toThrow(/into itself/);
  });

  it('moves into flex without making the node absolute and keeps bindings', () => {
    const doc = base();
    const moved = applyTransaction(
      doc,
      [{ op: 'move', nodeId: 'p1', parentId: 'row' }],
      ctx,
    ).doc;
    expect(moved.nodes.p1.placement).toEqual({ kind: 'flex' });
    expect(moved.nodes.p1.bindings?.running).toEqual({
      tagId: TAG,
      mode: 'read',
    });
    expect(moved.nodes.row.children).toEqual(['p1']);
    expect(moved.nodes.canvas.children).toEqual(['p2']);
  });

  it('reorders inside flex with indices relative to the original list', () => {
    let doc = base();
    doc = applyTransaction(
      doc,
      [
        { op: 'move', nodeId: 'p1', parentId: 'row' },
        { op: 'move', nodeId: 'p2', parentId: 'row' },
      ],
      ctx,
    ).doc;
    doc = applyTransaction(
      doc,
      [{ op: 'move', nodeId: 'p1', parentId: 'row', index: 2 }],
      ctx,
    ).doc;
    expect(doc.nodes.row.children).toEqual(['p2', 'p1']);
  });

  it('places grid children in the next free cell', () => {
    let doc = base();
    doc = applyTransaction(
      doc,
      [
        { op: 'move', nodeId: 'p1', parentId: 'grid' },
        { op: 'move', nodeId: 'p2', parentId: 'grid' },
      ],
      ctx,
    ).doc;
    expect(doc.nodes.p1.placement).toEqual({
      kind: 'grid',
      column: 1,
      row: 1,
      columnSpan: 1,
      rowSpan: 1,
    });
    expect(doc.nodes.p2.placement).toEqual({
      kind: 'grid',
      column: 2,
      row: 1,
      columnSpan: 1,
      rowSpan: 1,
    });
  });

  it('keeps the visual position when moving between free canvases', () => {
    const doc = base();
    const moved = applyTransaction(
      doc,
      [{ op: 'move', nodeId: 'p2', parentId: 'root' }],
      ctx,
    ).doc;
    // canvas at (100,50) + p2 at (200,20)
    expect(moved.nodes.p2.placement).toMatchObject({
      kind: 'free',
      x: 300,
      y: 70,
    });
  });

  it('converts children on layout change and back', () => {
    const doc = base();
    const flex = applyTransaction(
      doc,
      [
        {
          op: 'setLayout',
          nodeId: 'canvas',
          layout: { mode: 'flex', direction: 'row', gap: 10 },
        },
      ],
      ctx,
    ).doc;
    expect(flex.nodes.p1.placement).toEqual({ kind: 'flex' });
    const free = applyTransaction(
      flex,
      [{ op: 'setLayout', nodeId: 'canvas', layout: { mode: 'free' } }],
      ctx,
    ).doc;
    expect(free.nodes.p1.placement).toEqual({ kind: 'free', x: 0, y: 0 });
    expect(free.nodes.p2.placement).toEqual({ kind: 'free', x: 110, y: 0 });
  });

  it('groups and ungroups siblings preserving positions', () => {
    const doc = base();
    const grouped = applyTransaction(
      doc,
      [{ op: 'group', nodeIds: ['p2', 'p1'], groupId: 'g1' }],
      ctx,
    ).doc;
    expect(grouped.nodes.canvas.children).toEqual(['g1']);
    expect(grouped.nodes.g1.children).toEqual(['p1', 'p2']);
    expect(grouped.nodes.g1.placement).toEqual({ kind: 'free', x: 10, y: 20 });
    expect(grouped.nodes.p2.placement).toMatchObject({ x: 190, y: 0 });
    const ungrouped = applyTransaction(
      grouped,
      [{ op: 'ungroup', nodeId: 'g1' }],
      ctx,
    ).doc;
    expect(ungrouped.nodes.canvas.children).toEqual(['p1', 'p2']);
    expect(ungrouped.nodes.p2.placement).toMatchObject({ x: 200, y: 20 });
    expect(ungrouped.nodes.p1.bindings).toEqual(doc.nodes.p1.bindings);
  });

  it('duplicates with new ids and remapped internal references', () => {
    let doc = base();
    doc = applyTransaction(
      doc,
      [
        {
          op: 'setActions',
          nodeId: 'p2',
          actions: [
            { id: 'a1', event: 'click', type: 'openPopup', target: 'p1' },
          ],
        },
      ],
      ctx,
    ).doc;
    const result = applyTransaction(
      doc,
      [
        {
          op: 'duplicate',
          nodeId: 'canvas',
          idMap: { canvas: 'c2', p1: 'q1', p2: 'q2' },
        },
      ],
      ctx,
    );
    const copy = result.doc;
    expect(copy.nodes.c2.children).toEqual(['q1', 'q2']);
    expect(copy.nodes.q2.actions?.[0].target).toBe('q1');
    expect(copy.nodes.q2.actions?.[0].id).not.toBe('a1');
    expect(copy.nodes.q1.bindings).toEqual(doc.nodes.p1.bindings);
    expect(() =>
      applyTransaction(
        doc,
        [{ op: 'duplicate', nodeId: 'p1', idMap: { p1: 'p2' } }],
        ctx,
      ),
    ).toThrow(/already exists/);
  });

  it('protects locked nodes and locked branches', () => {
    let doc = base();
    doc = applyTransaction(
      doc,
      [{ op: 'update', nodeId: 'canvas', set: { locked: true } }],
      ctx,
    ).doc;
    expect(() =>
      applyTransaction(
        doc,
        [{ op: 'update', nodeId: 'p1', set: { 'props.label': 'x' } }],
        ctx,
      ),
    ).toThrow(/locked/);
    expect(() =>
      applyTransaction(doc, [{ op: 'remove', nodeId: 'p1' }], ctx),
    ).toThrow(/locked/);
    expect(() =>
      applyTransaction(
        doc,
        [{ op: 'move', nodeId: 'p1', parentId: 'row' }],
        ctx,
      ),
    ).toThrow(/locked/);
    const unlocked = applyTransaction(
      doc,
      [{ op: 'update', nodeId: 'canvas', set: { locked: false } }],
      ctx,
    ).doc;
    expect(unlocked.nodes.canvas.locked).toBe(false);
  });

  it('normalizes inserted placements to the parent layout', () => {
    const doc = base();
    const next = applyTransaction(
      doc,
      [insert('row', pump('p3', 500, 500))],
      ctx,
    ).doc;
    expect(next.nodes.p3.placement).toEqual({ kind: 'flex' });
  });
});

describe('rebaseOperations', () => {
  it('applies non-conflicting operations and reports conflicts', () => {
    const start = base();
    const current = applyTransaction(
      start,
      [{ op: 'update', nodeId: 'p1', set: { 'props.label': 'user edit' } }],
      ctx,
    ).doc;
    const ops: Operation[] = [
      { op: 'update', nodeId: 'p1', set: { 'props.label': 'agent edit' } },
      { op: 'update', nodeId: 'p2', set: { 'props.label': 'agent p2' } },
    ];
    const result = rebaseOperations(start, current, ops, ctx);
    expect(result.doc.nodes.p1.props?.label).toBe('user edit');
    expect(result.doc.nodes.p2.props?.label).toBe('agent p2');
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0].index).toBe(0);
  });

  it('skips operations depending on a skipped insert', () => {
    const start = base();
    const current = applyTransaction(
      start,
      [{ op: 'update', nodeId: 'row', set: { 'layout.gap': 20 } }],
      ctx,
    ).doc;
    const result = rebaseOperations(
      start,
      current,
      [
        insert('row', pump('p9', 0, 0)),
        { op: 'update', nodeId: 'p9', set: { name: 'x' } },
      ],
      ctx,
    );
    expect(result.applied).toHaveLength(0);
    expect(result.conflicts).toHaveLength(2);
  });
});

describe('assessRisk', () => {
  it('flags write actions and large deletions', () => {
    const doc = base();
    const ops: Operation[] = [
      {
        op: 'setActions',
        nodeId: 'p1',
        actions: [
          {
            id: 'w',
            event: 'click',
            type: 'writeTag',
            target: TAG,
            config: { mode: 'toggle' },
          },
        ],
      },
    ];
    const after = applyTransaction(doc, ops, ctx).doc;
    expect(assessRisk(doc, after, ops).risky).toBe(true);
    const safe: Operation[] = [
      { op: 'update', nodeId: 'p1', set: { name: 'x' } },
    ];
    expect(
      assessRisk(doc, applyTransaction(doc, safe, ctx).doc, safe).risky,
    ).toBe(false);
  });
});
