import { allFeatures, classifyIntent, hiddenTools } from './agent-intent';
import { runAgentLoop, type AgentLoopInput, type CompleteFn } from './agent-loop';
import { agentSystemPrompt, nativeTools } from './agent-loop-prompt';
import { renderPreview } from './render-preview';
import { fakePrisma, workspace } from './testing/agent-fixtures';

type Reply = Awaited<ReturnType<CompleteFn>>;

function scripted(...replies: Reply[]) {
  const calls: { messages: unknown[]; tools?: unknown[] }[] = [];
  const complete: CompleteFn = async (messages, options) => {
    calls.push({ messages: structuredClone(messages), tools: options.tools });
    const next = replies.shift();
    if (!next) throw new Error('No more replies');
    return next;
  };
  return { complete, calls };
}

const call = (id: string, name: string, args: unknown) => ({
  id,
  name,
  arguments: JSON.stringify(args),
});

function input(complete: CompleteFn, extra: Partial<AgentLoopInput> = {}): AgentLoopInput {
  const { draft, tools } = workspace([], fakePrisma([]));
  return {
    prompt: 'Tạo màn hình tổng quan trạm bơm',
    history: [],
    skills: [],
    draft,
    tools,
    complete,
    signal: new AbortController().signal,
    validate: async () => [],
    applyLegacy: async () => undefined,
    protocol: 'native',
    intent: classifyIntent({ prompt: 'Tạo màn hình tổng quan trạm bơm' }),
    ...extra,
  };
}

const layout = {
  root: {
    kind: 'column',
    children: [
      { kind: 'title', text: 'Trạm bơm' },
      { kind: 'row', children: [{ kind: 'metric', label: 'Lưu lượng', value: 12 }, { kind: 'metric', label: 'Áp suất', value: 3 }] },
      { kind: 'trend', height: 'fill' },
    ],
  },
};

describe('agent intent', () => {
  it('routes requests to the tool groups they need', () => {
    const build = classifyIntent({ prompt: 'Thiết kế màn hình dashboard trạm bơm' });
    expect(build.features.has('build')).toBe(true);
    expect(hiddenTools(build).has('simulate_model_parts')).toBe(true);
    expect(hiddenTools(build).has('build_layout')).toBe(false);
    expect(classifyIntent({ prompt: 'dịch màn hình này sang tiếng Anh' }).features.has('translate')).toBe(true);
    expect(classifyIntent({ prompt: 'cho cánh tay robot quay' }).features.has('model3d')).toBe(true);
    expect(classifyIntent({ prompt: 'đổi màu nút', widgetTypes: ['MODEL_3D'] }).features.has('model3d')).toBe(true);
    expect(classifyIntent({ prompt: 'đổi màu nút' }).features.has('build')).toBe(false);
  });

  it('cuts the prompt and the native tool list to the intent', () => {
    const intent = classifyIntent({ prompt: 'đổi màu nút Start' });
    const prompt = agentSystemPrompt([], { protocol: 'native', intent });
    expect(prompt).not.toContain('simulate_model_parts');
    expect(prompt).not.toContain('{"action":"tools"');
    expect(prompt).toContain('build_layout');
    const names = nativeTools(intent).map((tool) => tool.function.name);
    expect(names).toEqual(expect.arrayContaining(['build_layout', 'bind_tags', 'finish', 'ask_user']));
    expect(names).not.toContain('translate_screen');
    expect(names).not.toContain('propose_outline');
    expect(names).not.toContain('create_tags');
    expect(nativeTools(allFeatures()).map((tool) => tool.function.name)).toContain('propose_outline');
  });
});

describe('agent loop, native tool calls', () => {
  afterEach(() => jest.restoreAllMocks());

  it('runs calls, answers each call id and finishes through the finish tool', async () => {
    const model = scripted(
      { content: '', model: 'claude', toolCalls: [call('c1', 'build_layout', layout)] },
      { content: '', model: 'claude', toolCalls: [call('c2', 'finish', { message: 'Đã dựng màn hình.' })] },
    );
    const result = await runAgentLoop(input(model.complete, { outlineFirst: false }));
    expect(result).toMatchObject({ kind: 'proposal', message: 'Đã dựng màn hình.' });
    const second = model.calls[1].messages as { role: string; tool_call_id?: string; tool_calls?: unknown[] }[];
    const assistant = second.find((message) => message.role === 'assistant')!;
    expect(assistant.tool_calls).toHaveLength(1);
    expect(second.find((message) => message.role === 'tool')).toMatchObject({ tool_call_id: 'c1' });
    expect(model.calls[0].tools?.length).toBeGreaterThan(10);
  });

  it('returns an outline without editing and finishes plain text as an answer', async () => {
    const outline = {
      title: 'Tổng quan trạm bơm',
      regions: [
        { name: 'Header', content: 'Tên trạm, giờ' },
        { name: 'KPI', content: 'Lưu lượng, áp suất' },
      ],
    };
    const model = scripted({ content: '', model: 'claude', toolCalls: [call('c1', 'propose_outline', outline)] });
    const run = input(model.complete);
    const result = await runAgentLoop(run);
    expect(result).toMatchObject({ kind: 'outline', outline: { title: 'Tổng quan trạm bơm' } });
    expect(result.message).toContain('1. Header: Tên trạm, giờ');
    expect(run.draft.hasChanges()).toBe(false);

    const answer = scripted({ content: 'Màn hình đang trống.', model: 'claude' });
    await expect(runAgentLoop(input(answer.complete))).resolves.toMatchObject({ kind: 'answer', message: 'Màn hình đang trống.' });
  });

  it('asks again after an empty native reply', async () => {
    const model = scripted(
      { content: '', model: 'claude' },
      { content: '', model: 'claude', toolCalls: [call('c1', 'build_layout', layout)] },
      { content: '', model: 'claude', toolCalls: [call('c2', 'finish', { message: 'Xong.' })] },
    );
    await expect(runAgentLoop(input(model.complete, { outlineFirst: false }))).resolves.toMatchObject({ kind: 'proposal' });
    expect(JSON.stringify(model.calls[1].messages)).toContain('Your reply was empty');
  });

  it('accepts the outline action of the JSON protocol', async () => {
    const model = scripted({
      content: JSON.stringify({ action: 'outline', title: 'Login', regions: [{ name: 'Form', content: 'User, password' }] }),
      model: 'local',
    });
    await expect(runAgentLoop(input(model.complete, { protocol: 'json' }))).resolves.toMatchObject({ kind: 'outline' });
  });

  it('reviews a build once by eye before finishing', async () => {
    const render = jest
      .spyOn(renderPreview, 'render')
      .mockResolvedValue({ image: 'data:image/png;base64,draft', note: 'rendered' });
    const model = scripted(
      { content: '', model: 'claude', toolCalls: [call('c1', 'build_layout', layout)] },
      { content: '', model: 'claude', toolCalls: [call('c2', 'finish', { message: 'Xong.' })] },
      { content: '', model: 'claude', toolCalls: [call('c3', 'finish', { message: 'Xong, đã kiểm tra.' })] },
    );
    const result = await runAgentLoop(input(model.complete, { vision: true, outlineFirst: false }));
    expect(result).toMatchObject({ kind: 'proposal', message: 'Xong, đã kiểm tra.' });
    expect(render).toHaveBeenCalledTimes(1);
    const third = JSON.stringify(model.calls[2].messages);
    expect(third).toContain('senior HMI designer');
    expect(third).toContain('data:image/png;base64,draft');
  });

  it('does not review by eye without vision', async () => {
    const render = jest.spyOn(renderPreview, 'render');
    const model = scripted(
      { content: '', model: 'local', toolCalls: [call('c1', 'build_layout', layout)] },
      { content: '', model: 'local', toolCalls: [call('c2', 'finish', { message: 'Xong.' })] },
    );
    await expect(runAgentLoop(input(model.complete, { outlineFirst: false }))).resolves.toMatchObject({ kind: 'proposal' });
    expect(render).not.toHaveBeenCalled();
  });
});
