import { runAgentLoop, type AgentLoopInput } from './agent-loop';
import { renderPreview } from './render-preview';
import { workspace, fakePrisma } from './testing/agent-fixtures';

describe('agent preview before final', () => {
  afterEach(() => jest.restoreAllMocks());
  it('renders the unsaved draft, asks for comparison, then reattaches references and latest PNG', async () => {
    const { draft, tools } = workspace([], fakePrisma([]));
    draft.document.screen = { background: '#123456' };
    const render = jest
      .spyOn(renderPreview, 'render')
      .mockResolvedValue({
        image: 'data:image/png;base64,current',
        note: 'Compare with the reference images and fix differences',
      });
    const calls: unknown[][] = [];
    const input: AgentLoopInput = {
      prompt: 'Match reference',
      history: [],
      images: ['data:image/png;base64,reference'],
      skills: [],
      draft,
      tools,
      signal: new AbortController().signal,
      validate: async () => [],
      applyLegacy: async () => undefined,
      complete: async (messages) => {
        calls.push(structuredClone(messages));
        return {
          content: JSON.stringify({ action: 'final', message: 'done' }),
          model: 'vision-model',
        };
      },
    };
    await expect(runAgentLoop(input)).resolves.toMatchObject({
      message: 'done',
    });
    expect(render).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledWith(draft);
    expect(calls).toHaveLength(2);
    expect(JSON.stringify(calls[1])).toContain('fix differences');
    const parts = (calls[1] as { content: unknown }[]).flatMap((m) =>
      Array.isArray(m.content) ? m.content : [],
    );
    expect(
      parts.filter((p: { type: string }) => p.type === 'image_url'),
    ).toEqual([
      {
        type: 'image_url',
        image_url: { url: 'data:image/png;base64,reference' },
      },
      {
        type: 'image_url',
        image_url: { url: 'data:image/png;base64,current' },
      },
    ]);
  });
  it('does not auto-render without references', async () => {
    const { draft, tools } = workspace([], fakePrisma([]));
    const render = jest.spyOn(renderPreview, 'render');
    await runAgentLoop({
      prompt: 'Answer',
      history: [],
      skills: [],
      draft,
      tools,
      signal: new AbortController().signal,
      validate: async () => [],
      applyLegacy: async () => undefined,
      complete: async () => ({
        content: '{"action":"final","message":"done"}',
        model: 'text-model',
      }),
    });
    expect(render).not.toHaveBeenCalled();
  });
});
