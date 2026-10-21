import type { ScreenDocument } from '../../hmi-core';
import { PrismaService } from '../../database/prisma.service';
import {
  deleteTagWithBindings,
  withoutTagBindings,
} from './tag-binding-cleanup';

const GONE = '40000000-0000-4000-8000-000000000001';
const KEPT = '40000000-0000-4000-8000-000000000002';

function documentWith(
  nodes: ScreenDocument['nodes'],
  revision = 3,
): ScreenDocument {
  return {
    schemaVersion: 1,
    revision,
    screen: { width: 800, height: 600 },
    rootId: 'root',
    nodes,
  } as unknown as ScreenDocument;
}

const node = (id: string, bindings?: Record<string, unknown>) =>
  ({
    id,
    name: id,
    type: 'component',
    placement: {},
    size: {},
    ...(bindings ? { bindings } : {}),
  }) as unknown as ScreenDocument['nodes'][string];

describe('withoutTagBindings', () => {
  it('removes only the bindings to the tag and keeps other references', () => {
    const document = documentWith({
      a: node('a', {
        value: { tagId: GONE.toUpperCase(), mode: 'read' },
        color: {
          tagId: KEPT,
          mode: 'read',
          transform: { formulaTags: { f: GONE } },
        },
      }),
      b: node('b', { visible: { tagId: GONE, mode: 'read' } }),
      c: node('c', { value: { tagId: KEPT, mode: 'read' } }),
    });
    const result = withoutTagBindings(document, GONE);
    expect(result.removed).toBe(2);
    expect(Object.keys(result.document.nodes.a.bindings ?? {})).toEqual([
      'color',
    ]);
    // The formula variable naming the tag stays (shown as a broken reference).
    expect(
      result.document.nodes.a.bindings?.color.transform?.formulaTags,
    ).toEqual({ f: GONE });
    expect(result.document.nodes.b.bindings).toBeUndefined();
    expect(result.document.nodes.c).toBe(document.nodes.c);
  });

  it('returns the same document when nothing is bound to the tag', () => {
    const document = documentWith({
      c: node('c', { value: { tagId: KEPT, mode: 'read' } }),
    });
    expect(withoutTagBindings(document, GONE)).toEqual({
      document,
      removed: 0,
    });
  });
});

describe('deleteTagWithBindings', () => {
  it('deletes the tag and rewrites the documents of the screens bound to it', async () => {
    const documents: Record<string, ScreenDocument> = {
      s1: documentWith({
        a: node('a', { value: { tagId: GONE, mode: 'read' } }),
      }),
      s2: documentWith({
        b: node('b', { value: { tagId: KEPT, mode: 'read' } }),
      }),
    };
    const tx = {
      widgetBinding: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { widget: { screenId: 's1' } },
            { widget: { screenId: 's1' } },
            { widget: { screenId: 's2' } },
          ]),
      },
      screenDocumentRow: {
        findUnique: jest.fn(({ where }: { where: { screenId: string } }) =>
          Promise.resolve({
            revision: 3,
            document: documents[where.screenId],
          }),
        ),
        update: jest.fn(),
      },
      screen: { update: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
    };
    const deleteTag = jest.fn().mockResolvedValue({ id: GONE });

    const result = await deleteTagWithBindings(
      prisma as unknown as PrismaService,
      GONE,
      deleteTag as never,
    );

    expect(deleteTag).toHaveBeenCalledWith(tx);
    expect(result).toEqual({
      tag: { id: GONE },
      cleanup: { bindings: 1, screenIds: ['s1'] },
    });
    expect(tx.screenDocumentRow.findUnique).toHaveBeenCalledTimes(2);
    expect(tx.screenDocumentRow.update).toHaveBeenCalledTimes(1);
    const update = tx.screenDocumentRow.update.mock.calls[0][0] as {
      where: { screenId: string };
      data: { revision: number; document: ScreenDocument };
    };
    expect(update.where).toEqual({ screenId: 's1' });
    expect(update.data.revision).toBe(4);
    expect(update.data.document.revision).toBe(4);
    expect(update.data.document.nodes.a.bindings).toBeUndefined();
    expect(tx.screen.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { designVersion: { increment: 1 } },
    });
  });
});
