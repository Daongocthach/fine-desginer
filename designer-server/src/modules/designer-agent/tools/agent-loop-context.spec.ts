import { runAgentLoop, type CompleteFn } from './agent-loop';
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

describe('agent context and repair limits', () => {
  it('moves references to the latest user message on every call, including format recovery', async () => {
    const calls: unknown[][] = [];
    const replies = [
      'bad json',
      JSON.stringify({
        action: 'tools',
        calls: [{ tool: 'get_screen_summary', args: {} }],
      }),
      JSON.stringify({ action: 'answer', message: 'ok' }),
    ];
    const complete: CompleteFn = async (messages) => {
      calls.push(structuredClone(messages));
      return { content: replies.shift()!, model: 'm' };
    };
    await runAgentLoop({
      ...loopInput(complete).input,
      images: ['data:image/png;base64,reference'],
    });
    for (const call of calls) {
      const messages = call as { role: string; content: unknown }[];
      const withImages = messages.filter((message) =>
        Array.isArray(message.content),
      );
      expect(withImages).toHaveLength(1);
      expect(withImages[0]).toBe(
        messages.filter((message) => message.role === 'user').at(-1),
      );
      expect(JSON.stringify(withImages[0])).toContain(
        'data:image/png;base64,reference',
      );
    }
  });

  it('warns with two calls left, finishes gracefully, and rejects actual overruns', async () => {
    const original = process.env.AI_AGENT_MAX_STEPS;
    process.env.AI_AGENT_MAX_STEPS = '3';
    try {
      const read = {
        action: 'tools',
        calls: [{ tool: 'get_screen_summary', args: {} }],
      };
      const model = scripted(read, read, { action: 'final', message: 'ok' });
      await expect(
        runAgentLoop(loopInput(model.complete).input),
      ).resolves.toMatchObject({ message: 'ok' });
      expect(JSON.stringify(model.calls[1])).toContain('Finish now');
      const overrun = scripted(read, read, read);
      await expect(
        runAgentLoop(loopInput(overrun.complete).input),
      ).rejects.toThrow('giới hạn bước');
      expect(overrun.calls).toHaveLength(3);
    } finally {
      if (original === undefined) delete process.env.AI_AGENT_MAX_STEPS;
      else process.env.AI_AGENT_MAX_STEPS = original;
    }
  });

  it('feeds layout issues back twice and retains the proposal lint report', async () => {
    const model = scripted(
      {
        action: 'tools',
        calls: [
          {
            tool: 'add_widgets',
            args: {
              widgets: [
                {
                  type: 'TEXT',
                  name: 'A',
                  x: 0,
                  y: 0,
                  width: 20,
                  height: 20,
                  config: { text: 'Very long text', fontSize: 8 },
                },
                { type: 'TEXT', name: 'B', x: 0, y: 0, width: 20, height: 20 },
              ],
            },
          },
        ],
      },
      { action: 'final', message: 'first' },
      { action: 'final', message: 'second' },
      { action: 'final', message: 'third' },
    );
    const result = await runAgentLoop(loopInput(model.complete).input);
    expect(result.kind).toBe('proposal');
    expect(
      result.steps.filter((step) => step.tool === 'lint_screen'),
    ).toHaveLength(2);
    if (result.kind === 'proposal') {
      expect(result.lint.issues.map((issue) => issue.rule)).toEqual(
        expect.arrayContaining(['overlap', 'small-font', 'text-overflow']),
      );
      expect(result.lint.score).toBeLessThan(100);
    }
  });

  it('does not repair existing issues on unchanged widgets', async () => {
    const model = scripted(
      {
        action: 'tools',
        calls: [
          {
            tool: 'add_widgets',
            args: { widgets: [{ type: 'TEXT', name: 'New', x: 100, y: 100 }] },
          },
        ],
      },
      { action: 'final', message: 'ok' },
    );
    const { input } = loopInput(model.complete, {
      widgets: [
        {
          id: 'old',
          type: 'TEXT',
          name: 'Old',
          position: { x: -20, y: 0, width: 20, height: 20 },
          config: { fontSize: 8, text: 'long text' },
        },
      ],
    });
    const result = await runAgentLoop(input);
    expect(result.steps.some((step) => step.tool === 'lint_screen')).toBe(
      false,
    );
  });
});

describe('model history bounds', () => {
  it('keeps assistant replies and assistant history to 4000 characters', async () => {
    const calls: unknown[][] = [];
    const replies = [
      {
        action: 'tools',
        calls: [{ tool: 'get_screen_summary', args: {} }],
        rationale: 'x'.repeat(9000),
      },
      { action: 'answer', message: 'ok' },
    ];
    const complete: CompleteFn = async (messages) => {
      calls.push(structuredClone(messages));
      return { content: JSON.stringify(replies.shift()), model: 'm' };
    };
    const input = loopInput(complete).input;
    await runAgentLoop({
      ...input,
      history: [{ role: 'assistant', content: 'h'.repeat(9000) }],
    });
    const assistants = (calls[1] as { role: string; content: string }[]).filter(
      (message) => message.role === 'assistant',
    );
    expect(assistants.map((message) => message.content.length)).toEqual([
      4000, 4000,
    ]);
  });

  it('uses 24 calls by default and ignores invalid budget overrides', async () => {
    const original = process.env.AI_AGENT_MAX_STEPS;
    try {
      for (const override of [undefined, '0', '-2', '1.5', 'NaN']) {
        if (override === undefined) delete process.env.AI_AGENT_MAX_STEPS;
        else process.env.AI_AGENT_MAX_STEPS = override;
        const model = scripted(
          ...Array.from({ length: 23 }, () => ({
            action: 'tools',
            calls: [{ tool: 'get_screen_summary', args: {} }],
          })),
          { action: 'final', message: 'ok' },
        );
        await expect(
          runAgentLoop(loopInput(model.complete).input),
        ).resolves.toMatchObject({ message: 'ok' });
        expect(model.calls).toHaveLength(24);
      }
    } finally {
      if (original === undefined) delete process.env.AI_AGENT_MAX_STEPS;
      else process.env.AI_AGENT_MAX_STEPS = original;
    }
  });
});
