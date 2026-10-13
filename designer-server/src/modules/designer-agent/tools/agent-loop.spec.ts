import { BadRequestException } from '@nestjs/common';
import { runAgentLoop, type CompleteFn } from './agent-loop';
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
    expect(JSON.stringify(model.calls[0][0])).toContain('match_tags');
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
