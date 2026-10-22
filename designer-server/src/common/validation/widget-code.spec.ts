import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { validateWidgetCode } from './widget-code';

const id = '10000000-0000-4000-8000-000000000001';
describe('widget code references', () => {
  const findFirst = jest.fn();
  const db = { projectCodeAsset: { findFirst } } as unknown as PrismaService;
  beforeEach(() => jest.resetAllMocks());
  it('allows unlinking without querying assets', async () => {
    await validateWidgetCode(db, 'project', {
      htmlAssetId: null,
      scriptAssetId: null,
    });
    expect(findFirst).not.toHaveBeenCalled();
  });
  it('restricts linked HTML to the same project and kind', async () => {
    findFirst.mockResolvedValue({ id });
    await validateWidgetCode(db, 'project', { htmlAssetId: id });
    expect(findFirst).toHaveBeenCalledWith({
      where: { id, projectId: 'project', kind: 'HTML' },
    });
  });
  it('rejects missing, foreign-project or wrong-kind assets', async () => {
    findFirst.mockResolvedValue(null);
    await expect(
      validateWidgetCode(db, 'project', { scriptAssetId: id }),
    ).rejects.toThrow(BadRequestException);
  });
  it('accepts well-formed HTML tag references', async () => {
    await validateWidgetCode(db, 'project', {
      htmlTagRefs: [
        { name: 'Tank1.Level', tagId: id },
        { name: 'Pump1.Start', tagId: id, write: true },
      ],
    });
    await validateWidgetCode(db, 'project', { htmlTagRefs: null });
  });
  it('rejects malformed HTML tag references', async () => {
    for (const htmlTagRefs of [
      'x',
      [{ name: 'A', tagId: 'nope' }],
      [{ name: '', tagId: id }],
      [{ name: 'A', tagId: id, write: 'yes' }],
      [{ name: 'A', tagId: id, extra: 1 }],
      Array.from({ length: 201 }, () => ({ name: 'A', tagId: id })),
    ])
      await expect(
        validateWidgetCode(db, 'project', { htmlTagRefs }),
      ).rejects.toThrow(BadRequestException);
  });
  it('accepts inline HTML without querying assets', async () => {
    await validateWidgetCode(db, 'project', {
      htmlSource: '<div>ok</div>',
      htmlFileName: 'file.html',
    });
    await validateWidgetCode(db, 'project', {
      htmlSource: null,
      htmlFileName: null,
    });
    expect(findFirst).not.toHaveBeenCalled();
  });
  it.each([
    { htmlSource: 42 },
    { htmlSource: 'x'.repeat(100_001) },
    { htmlFileName: 'x'.repeat(151) },
    { htmlAssetId: 'invalid' },
    { scriptEvent: 'onTimer' },
    { scriptFunction: 'x();' },
  ])('rejects malformed configuration %j', async (config) => {
    await expect(validateWidgetCode(db, 'project', config)).rejects.toThrow(
      BadRequestException,
    );
  });
});
