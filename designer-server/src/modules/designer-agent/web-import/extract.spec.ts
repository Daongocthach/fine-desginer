import { runInNewContext } from 'node:vm';
import type { Page } from 'playwright-core';
import { extractPage } from './extract';

describe('extractPage browser expression', () => {
  function browserPage(root: unknown) {
    const querySelector = jest.fn().mockReturnValue(root);
    // Match Playwright string evaluation without invoking a returned function.
    const evaluate = jest.fn(async (expression: string) =>
      runInNewContext(expression, {
        document: { querySelector },
        getComputedStyle: () => ({ display: 'none' }),
      }),
    );
    return { page: { evaluate } as unknown as Page, querySelector, evaluate };
  }

  it('invokes extraction and preserves quoted and escaped selectors', async () => {
    const rect = { x: 1, y: 2, width: 300, height: 200 };
    const { page, querySelector, evaluate } = browserPage({
      querySelectorAll: () => [],
      getBoundingClientRect: () => rect,
    });
    const selector = '[data-name="a\\\\b\'c"]';
    await expect(extractPage(page, selector)).resolves.toEqual({
      root: rect,
      elements: [],
      notes: [],
    });
    expect(querySelector).toHaveBeenCalledWith(selector);
    expect(evaluate.mock.calls[0]).toHaveLength(1);
  });

  it('rejects an unmatched root selector', async () => {
    const { page } = browserPage(null);
    await expect(extractPage(page, '#missing')).rejects.toThrow(
      'Import root selector did not match',
    );
  });

  it('executes the DOM size guard before walking elements', async () => {
    const { page } = browserPage({
      querySelectorAll: () => Array.from({ length: 1500 }, () => ({})),
    });
    await expect(extractPage(page, 'body')).rejects.toThrow(
      'Web import exceeds 1500 elements',
    );
  });
});
