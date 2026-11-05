import { BadRequestException } from '@nestjs/common';
import {
  repairJsonBrackets,
  runAgentLoop,
  type CompleteFn,
} from './agent-loop';
import { IdAliases, compact } from './model-format';
import { runQuickCommand } from './quick-commands';
import { fakePrisma, tag, workspace } from './testing/agent-fixtures';

const RUN = '20000000-0000-4000-8000-000000000001';
const FAULT = '20000000-0000-4000-8000-000000000002';
const TAGS = [tag(RUN, 'P201_Run'), tag(FAULT, 'P201_Fault')];

/** Model double replying with the scripted JSON objects in order. */
function scripted(...replies: object[]) {
  const calls: unknown[][] = [];
  const complete: CompleteFn = async (messages) => {
    calls.push(structuredClone(messages));
    const next = replies.shift();
    if (!next) throw new Error('No more replies');
    return { content: JSON.stringify(next), model: 'local-test' };
  };
  return { complete, calls };
}

function loopInput(
  complete: CompleteFn,
  options: {
    validate?: () => Promise<string[]>;
    widgets?: Parameters<typeof workspace>[0];
  } = {},
) {
  const { draft, tools } = workspace(options.widgets ?? [], fakePrisma(TAGS));
  return {
    draft,
    input: {
      prompt: 'Thêm bơm P201',
      history: [],
      skills: [],
      draft,
      tools,
      complete,
      signal: new AbortController().signal,
      validate: options.validate ?? (async () => []),
      applyLegacy: async () => undefined,
    },
  };
}

describe('agent loop', () => {
  it('runs tool calls, feeds results back and returns a proposal', async () => {
    const model = scripted(
      { action: 'tools', calls: [{ tool: 'get_screen_summary', args: {} }] },
      {
        action: 'tools',
        calls: [
          { tool: 'add_equipment', args: { kind: 'pump', label: 'Bơm P201' } },
        ],
      },
      { action: 'final', message: 'Đã thêm bơm P201.' },
    );
    const { input, draft } = loopInput(model.complete);
    const steps: string[] = [];
    const result = await runAgentLoop({
      ...input,
      onStep: (step) => steps.push(step.tool),
    });
    expect(result.kind).toBe('proposal');
    expect(result.message).toBe('Đã thêm bơm P201.');
    expect(steps).toEqual(['get_screen_summary', 'add_equipment']);
    expect(
      draft.widgets.find(
        (item) =>
          item.type === 'ICON' && item.config?.iconStatusEnabled === true,
      )!.bindings,
    ).toHaveLength(2);
    const lastRequest = JSON.stringify(model.calls[2]);
    expect(lastRequest).toContain('RESULT add_equipment');
    // The system prompt lists the design tools only.
    const system = JSON.stringify(model.calls[0][0]);
    expect(system).toContain('search_scada_symbols');
    expect(system).not.toContain('match_tags');
  });

  it('returns tool errors to the model so it can correct itself', async () => {
    const model = scripted(
      {
        action: 'tool',
        tool: 'add_widgets',
        args: { widgets: [{ type: 'NOPE', name: 'x', x: 0, y: 0 }] },
      },
      {
        action: 'tool',
        tool: 'add_widgets',
        args: { widgets: [{ type: 'TEXT', name: 'Tiêu đề', x: 24, y: 24 }] },
      },
      { action: 'final', message: 'ok' },
    );
    const { input, draft } = loopInput(model.complete);
    const result = await runAgentLoop(input);
    expect(result.kind).toBe('proposal');
    expect(JSON.stringify(model.calls[1])).toContain('ERROR add_widgets');
    expect(draft.widgets).toHaveLength(1);
  });

  it('answers questions without changes', async () => {
    const model = scripted({ action: 'answer', message: 'Dùng nút Publish.' });
    const { input } = loopInput(model.complete);
    await expect(runAgentLoop(input)).resolves.toMatchObject({
      kind: 'answer',
      message: 'Dùng nút Publish.',
    });
  });

  it('asks the model to repair a draft that fails validation', async () => {
    let checks = 0;
    const model = scripted(
      {
        action: 'tool',
        tool: 'add_widgets',
        args: { widgets: [{ type: 'TEXT', name: 'A', x: 0, y: 0 }] },
      },
      { action: 'final', message: 'xong' },
      { action: 'final', message: 'đã sửa' },
    );
    const { input } = loopInput(model.complete, {
      validate: async () => {
        checks += 1;
        if (checks === 1) throw new BadRequestException('Widget A is invalid');
        return [];
      },
    });
    const result = await runAgentLoop(input);
    expect(result.message).toBe('đã sửa');
    expect(JSON.stringify(model.calls[2])).toContain('Widget A is invalid');
  });

  it('sends one round of lint fixes before finishing', async () => {
    const pump = (name: string, x: number) => ({
      type: 'ICON',
      name,
      x,
      y: 40,
      width: 120,
      parentWidgetId: 'diagram',
      config: { iconSet: 'scada', symbol: 'template-motor-pump' },
    });
    const model = scripted(
      {
        action: 'tool',
        tool: 'add_widgets',
        args: {
          widgets: [
            {
              ref: 'diagram',
              type: 'PANEL',
              name: 'Sơ đồ',
              x: 0,
              y: 0,
              width: 800,
              height: 300,
            },
            pump('Bơm 1', 20),
            pump('Bơm 2', 400),
          ],
        },
      },
      { action: 'final', message: 'xong' },
      {
        action: 'tool',
        tool: 'add_widgets',
        args: {
          widgets: [
            {
              type: 'ICON',
              name: 'Ống',
              x: 140,
              y: 80,
              width: 260,
              height: 20,
              parentWidgetId: 'Sơ đồ',
              config: { iconSet: 'pipe', pipeShape: 'lr' },
            },
          ],
        },
      },
      { action: 'final', message: 'đã nối ống' },
    );
    const { input } = loopInput(model.complete);
    const result = await runAgentLoop(input);
    expect(JSON.stringify(model.calls[2])).toContain('không có đường ống');
    expect(result.message).toBe('đã nối ống');
    expect(
      result.kind === 'proposal' &&
        result.lint.issues.some((issue) => issue.rule === 'missing-pipes'),
    ).toBe(false);
  });

  it('accepts prose around the JSON and recovers from invalid replies', async () => {
    const replies = ['Sure! {"action":"answer","message":"Xin chào"}'];
    const complete: CompleteFn = async () => ({
      content: replies.shift()!,
      model: 'm',
    });
    const { input } = loopInput(complete);
    await expect(runAgentLoop(input)).resolves.toMatchObject({
      message: 'Xin chào',
    });

    const bad = ['not json', 'still not', '{"action":"answer","message":"ok"}'];
    const recovering: CompleteFn = async () => ({
      content: bad.shift()!,
      model: 'm',
    });
    await expect(
      runAgentLoop(loopInput(recovering).input),
    ).resolves.toMatchObject({ message: 'ok' });
  });

  it('repairs misplaced brackets in long replies', () => {
    // As Gemini writes a big HTML widget: "]" closes "calls" while a call is open.
    const html = '<div class=\\"a\\">{x} [y]</div>';
    const broken = `{"action":"tools","calls":[{"tool":"add_widgets","args":{"widgets":[{"type":"HTML","config":{"html":"${html}"}}]}],"message":""}`;
    expect(() => JSON.parse(broken)).toThrow();
    const repaired = JSON.parse(repairJsonBrackets(broken));
    expect(repaired).toEqual({
      action: 'tools',
      calls: [
        {
          tool: 'add_widgets',
          args: {
            widgets: [
              {
                type: 'HTML',
                config: { html: '<div class="a">{x} [y]</div>' },
              },
            ],
          },
        },
      ],
      message: '',
    });
    // Extra closers after the object, a stray closer and missing closers.
    expect(JSON.parse(repairJsonBrackets('{"a":[1]}]}'))).toEqual({ a: [1] });
    expect(JSON.parse(repairJsonBrackets('{"a":1]}'))).toEqual({ a: 1 });
    expect(JSON.parse(repairJsonBrackets('ok: {"a":{"b":[1'))).toEqual({
      a: { b: [1] },
    });
  });

  it('runs a reply with misplaced brackets instead of asking again', async () => {
    const replies = [
      '{"action":"tools","calls":[{"tool":"add_widgets","args":{"widgets":[{"ref":"t","type":"TEXT","name":"Tiêu đề","x":0,"y":0,"width":200,"height":40,"config":{"text":"A]}"}}]}],"x":1}',
      '{"action":"final","message":"Xong"}',
    ];
    const contents: string[] = [];
    const complete: CompleteFn = async (messages) => {
      contents.push(JSON.stringify(messages.at(-1)));
      return { content: replies.shift()!, model: 'm' };
    };
    const { input, draft } = loopInput(complete);
    await expect(runAgentLoop(input)).resolves.toMatchObject({
      kind: 'proposal',
    });
    expect(draft.widgets.map((widget) => widget.name)).toContain('Tiêu đề');
    expect(contents[1]).not.toContain('not one valid JSON');
  });

  it('accepts common protocol slips without an extra round trip', async () => {
    const model = scripted(
      // Tool name as the action, OpenAI-like call shape, "final" as a tool.
      { action: 'get_screen_summary', args: {} },
      {
        action: 'tools',
        calls: [
          {
            name: 'add_widgets',
            arguments: JSON.stringify({
              widgets: [{ type: 'TEXT', name: 'Tiêu đề', x: 24, y: 24 }],
            }),
          },
          { tool: 'final', args: { message: 'Đã thêm tiêu đề.' } },
        ],
      },
    );
    const { input, draft } = loopInput(model.complete);
    const steps: string[] = [];
    const result = await runAgentLoop({
      ...input,
      onStep: (step) => steps.push(`${step.tool}:${step.ok}`),
    });
    expect(result).toMatchObject({
      kind: 'proposal',
      message: 'Đã thêm tiêu đề.',
    });
    expect(steps).toEqual(['get_screen_summary:true', 'add_widgets:true']);
    expect(draft.widgets).toHaveLength(1);
    expect(model.calls).toHaveLength(2);
  });

  it('does not finish through a "final" tool when another call failed', async () => {
    const model = scripted(
      {
        action: 'tools',
        calls: [
          { tool: 'add_widgets', args: { widgets: [{ type: 'NOPE' }] } },
          { tool: 'final', args: { message: 'xong' } },
        ],
      },
      { action: 'done', message: 'không đổi gì' },
    );
    const { input } = loopInput(model.complete);
    const result = await runAgentLoop(input);
    expect(result).toMatchObject({ kind: 'answer', message: 'không đổi gì' });
    expect(JSON.stringify(model.calls[1])).toContain('Not finished');
  });

  it('sends the screen and tags up front with short ids and no repeated keys', async () => {
    const PANEL = '30000000-0000-4000-8000-000000000001';
    const model = scripted(
      {
        action: 'tools',
        calls: [
          {
            tool: 'bind_tags',
            args: {
              bindings: [{ widgetId: '@1', property: 'value', tagId: '@2' }],
            },
          },
        ],
      },
      { action: 'final', message: 'Đã gắn @2 cho @1.' },
    );
    const { input, draft } = loopInput(model.complete, {
      widgets: [
        {
          id: PANEL,
          name: 'Đèn bơm',
          type: 'NUMERIC_VALUE',
          position: { x: 0, y: 0, width: 80, height: 80 },
          config: {},
          bindings: [],
          actions: [],
        },
      ],
    });
    input.tools.selection = [PANEL];
    const result = await runAgentLoop(input);
    const first = String(
      (model.calls[0].at(-1) as { content: string }).content,
    );
    expect(first).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    expect(JSON.parse(first)).toMatchObject({
      selection: ['@1'],
      widgets: [{ id: '@1', name: 'Đèn bơm', type: 'NUMERIC_VALUE' }],
      tags: {
        cols: ['id', 'name', 'type'],
        rows: [
          ['@2', 'P201_Run', 'Boolean'],
          ['@3', 'P201_Fault', 'Boolean'],
        ],
      },
      bindable: { NUMERIC_VALUE: ['value', 'visible', 'color'] },
    });
    expect(draft.widget(PANEL).bindings).toEqual([
      expect.objectContaining({ property: 'value', tagId: RUN }),
    ]);
    expect(result.message).toBe('Đã gắn P201_Run cho Đèn bơm.');
  });

  it('shortens old tool results and resends replies without prose', async () => {
    const lookups = Array.from({ length: 6 }, () => ({
      action: 'tools',
      calls: [{ tool: 'get_screen_summary', args: {} }],
    }));
    const replies = [...lookups, { action: 'answer', message: 'ok' }];
    const calls: { role: string; content: string }[][] = [];
    const complete: CompleteFn = async (messages) => {
      calls.push(
        structuredClone(messages) as { role: string; content: string }[],
      );
      return {
        content: `Sure:\n${JSON.stringify(replies.shift())}`,
        model: 'm',
      };
    };
    const widgets = Array.from({ length: 60 }, (_, index) => ({
      id: `w${index}`,
      name: `Đèn ${index} ${'x'.repeat(150)}`,
      type: 'LED',
      position: { x: index * 10, y: 0, width: 8, height: 8 },
      config: {},
      bindings: [],
      actions: [],
    }));
    await runAgentLoop(loopInput(complete, { widgets }).input);
    const last = calls.at(-1)!;
    const results = last.filter((item) => item.content.startsWith('RESULT'));
    expect(results).toHaveLength(6);
    expect(
      results.slice(0, 2).every((item) => item.content.length < 2100),
    ).toBe(true);
    expect(results.slice(-4).every((item) => item.content.length > 6000)).toBe(
      true,
    );
    expect(
      last
        .filter((item) => item.role === 'assistant')
        .map((item) => item.content),
    ).toContain(JSON.stringify(lookups[0]));
  });

  it('formats lists as tables and maps ids both ways', () => {
    expect(
      compact({
        a: null,
        b: {},
        c: '',
        list: [
          { id: 1, name: 'x' },
          { id: 2, unit: 'Hz' },
        ],
      }),
    ).toEqual({
      list: {
        cols: ['id', 'name', 'unit'],
        rows: [
          [1, 'x', null],
          [2, null, 'Hz'],
        ],
      },
    });
    const ids = new IdAliases();
    expect(ids.text(`${RUN} ${FAULT} ${RUN}`)).toBe('@1 @2 @1');
    expect(ids.resolve({ ids: ['@2', '@9', 'Bơm 1'] })).toEqual({
      ids: [FAULT, '@9', 'Bơm 1'],
    });
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    const { input } = loopInput(scripted().complete);
    await expect(
      runAgentLoop({ ...input, signal: controller.signal }),
    ).rejects.toThrow();
  });
});

describe('quick commands', () => {
  const widgets = [
    {
      id: 'w1',
      name: 'Bơm P201',
      type: 'PUMP',
      position: { x: 13, y: 40, width: 120, height: 120 },
      bindings: [],
      config: {},
    },
    {
      id: 'w2',
      name: 'Nhãn',
      type: 'TEXT',
      position: { x: 300, y: 41, width: 100, height: 40 },
      bindings: [],
      config: {},
    },
  ];

  it('binds, arranges and reports without a model', async () => {
    const bound = workspace(structuredClone(widgets), fakePrisma(TAGS), ['w1']);
    const bind = await runQuickCommand('/gantag', bound.tools);
    expect(bind.kind).toBe('proposal');
    expect(bound.draft.widget('w1').bindings).toHaveLength(2);

    const arranged = workspace(structuredClone(widgets), fakePrisma(TAGS), [
      'w1',
      'w2',
    ]);
    await runQuickCommand('/xep trai', arranged.tools);
    expect(arranged.draft.widget('w2').position?.x).toBe(13);

    const lint = await runQuickCommand(
      '/kiemtra',
      workspace(structuredClone(widgets), fakePrisma(TAGS)).tools,
    );
    expect(lint).toMatchObject({
      kind: 'answer',
      message: expect.stringContaining('Điểm màn hình'),
    });
  });

  it('adds equipment and renames tags', async () => {
    const equipment = workspace([], fakePrisma(TAGS));
    const added = await runQuickCommand('/thietbi bơm P201', equipment.tools);
    expect(added.message).toContain('run ← P201_Run');

    const rename = workspace([], fakePrisma(TAGS));
    const result = await runQuickCommand(
      '/doiten P201 => Bom201',
      rename.tools,
    );
    expect(result.kind).toBe('proposal');
    expect(rename.draft.tagOperations).toHaveLength(2);
  });

  it('shows help for unknown commands and explains bad syntax', async () => {
    const { tools } = workspace([], fakePrisma(TAGS));
    await expect(runQuickCommand('/abc', tools)).resolves.toMatchObject({
      message: expect.stringContaining('/kiemtra'),
    });
    await expect(runQuickCommand('/doiten P201', tools)).rejects.toThrow(
      'Cú pháp',
    );
    await expect(runQuickCommand('/timtag p201', tools)).resolves.toMatchObject(
      { message: expect.stringContaining('2 tag') },
    );
  });
});
