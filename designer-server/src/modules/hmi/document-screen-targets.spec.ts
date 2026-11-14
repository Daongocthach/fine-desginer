import { createDocument } from '../../hmi-core';
import { documentScreenTargetIssues } from './document-screen-targets';

const target = '10000000-0000-4000-8000-000000000001';
const projectId = 'project';

describe('document screen action targets', () => {
  it.each([
    ['openPopup', 'POPUP', 0],
    ['navigate', 'PAGE', 0],
    ['openPopup', 'PAGE', 1],
    ['navigate', 'POPUP', 1],
  ])('%s checks screen type %s', async (type, screenType, count) => {
    const document = createDocument({ width: 100, height: 100 });
    document.nodes[document.rootId].actions = [
      { id: 'action', event: 'click', type: type as 'navigate', target },
    ];
    const findMany = jest
      .fn()
      .mockResolvedValue([{ id: target, projectId, type: screenType }]);
    const issues = await documentScreenTargetIssues(
      { screen: { findMany } } as never,
      projectId,
      document,
      true,
    );
    expect(issues).toHaveLength(count);
    if (count) expect(issues[0].severity).toBe('error');
  });
  it('checks non-click legacy actions and project ownership', async () => {
    const document = createDocument({ width: 100, height: 100 });
    document.nodes[document.rootId].meta = {
      legacyActions: [{ event: 'PRESS', action: 'OPEN_POPUP', target }],
    };
    const findMany = jest
      .fn()
      .mockResolvedValue([{ id: target, projectId: 'other', type: 'POPUP' }]);
    expect(
      await documentScreenTargetIssues(
        { screen: { findMany } } as never,
        projectId,
        document,
        false,
      ),
    ).toEqual([
      expect.objectContaining({
        severity: 'error',
        message: expect.stringContaining('another project'),
      }),
    ]);
    findMany.mockResolvedValue([]);
    expect(
      await documentScreenTargetIssues(
        { screen: { findMany } } as never,
        projectId,
        document,
        false,
      ),
    ).toEqual([expect.objectContaining({ severity: 'warning' })]);
  });
});
