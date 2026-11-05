import type { PrismaService } from '../../../database/prisma.service';
import { AgentDraft } from '../tools/agent-draft';
import { createToolContext, runTool, AGENT_TOOLS } from '../tools/agent-tools';
import { fakePrisma } from '../tools/testing/agent-fixtures';
import { capturePage } from './capture';
import { AssetsService } from '../../hmi/assets.service';
jest.mock('./capture', () => ({ capturePage: jest.fn() }));
const capture = jest.mocked(capturePage);
function setup() {
  const prisma = fakePrisma([]);
  const draft = new AgentDraft(
    { widgets: [] },
    { id: 'screen', projectId: 'project', width: 800, height: 600 },
  );
  return createToolContext(prisma as unknown as PrismaService, draft);
}
describe('import_web_design draft tool', () => {
  beforeEach(() => jest.clearAllMocks());
  it('registers as a proposal and adds validated native widgets to the draft', async () => {
    capture.mockResolvedValue({
      extraction: {
        root: { x: 0, y: 0, width: 400, height: 300 },
        notes: [],
        elements: [
          {
            index: 0,
            role: 'text',
            name: 'title',
            text: 'Welcome',
            rect: { x: 20, y: 20, width: 200, height: 40 },
            style: { fontSize: '24px', color: '#fff' },
          },
        ],
      },
      sourcePreview: 'cG5n',
      finalUrl: 'https://design.test/login',
    });
    const context = setup();
    const result = await runTool(
      'import_web_design',
      { html: '<h1>Welcome</h1>' },
      context,
    );
    expect(AGENT_TOOLS.get('import_web_design')?.kind).toBe('propose');
    expect(context.draft.widgets).toHaveLength(1);
    expect(context.draft.widgets[0]).toMatchObject({
      type: 'TEXT',
      name: 'title',
      config: { text: 'Welcome', fontSize: 24 },
    });
    expect(result).toMatchObject({
      counts: { TEXT: 1 },
      finalUrl: 'https://design.test/login',
      sourcePreview: 'cG5n',
    });
    expect(context.draft.base.widgets).toEqual([]);
  });
  it('rejects missing palette types without changing the draft', async () => {
    capture.mockResolvedValue({
      extraction: {
        root: { x: 0, y: 0, width: 100, height: 100 },
        notes: [],
        elements: [
          {
            index: 0,
            role: 'input',
            name: 'field',
            text: '',
            rect: { x: 0, y: 0, width: 100, height: 30 },
            style: {},
          },
        ],
      },
      sourcePreview: '',
      finalUrl: undefined,
    });
    const context = setup();
    await expect(
      runTool('import_web_design', { html: '<input>' }, context),
    ).rejects.toThrow('unavailable');
    expect(context.draft.widgets).toEqual([]);
  });
  it('persists captured bytes through AssetsService using the current project', async () => {
    const upload = jest
      .spyOn(AssetsService.prototype, 'upload')
      .mockResolvedValue({
        url: '/uploads/projects/project/assets/image.webp',
      } as Awaited<ReturnType<AssetsService['upload']>>);
    capture.mockImplementation(async (_args, persist) => {
      const item = {
        index: 0,
        role: 'image' as const,
        name: 'logo',
        text: '',
        rect: { x: 0, y: 0, width: 20, height: 20 },
        style: {},
      };
      await persist(Buffer.from('png'), item);
      return {
        extraction: { root: item.rect, elements: [], notes: [] },
        sourcePreview: '',
        finalUrl: undefined,
      };
    });
    try {
      await runTool('import_web_design', { html: '<img>' }, setup());
      expect(upload).toHaveBeenCalledWith(
        'project',
        expect.objectContaining({ buffer: Buffer.from('png') }),
        undefined,
      );
    } finally {
      upload.mockRestore();
    }
  });
});
