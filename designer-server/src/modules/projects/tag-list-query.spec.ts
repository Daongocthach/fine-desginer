import { tagListWhere } from './tag-list-query';

const projectId = '10000000-0000-4000-8000-000000000001';
const datasourceId = '30000000-0000-4000-8000-000000000001';

describe('tagListWhere', () => {
  it('is always limited to the project', () => {
    expect(tagListWhere(projectId)).toEqual({ projectId });
  });

  it('matches a connection of the project or one of its legacy ids', () => {
    expect(tagListWhere(projectId, undefined, datasourceId)).toEqual({
      projectId,
      datasource: {
        OR: [
          { id: datasourceId },
          { legacyIds: { some: { legacyId: datasourceId } } },
        ],
      },
    });
  });

  it('combines the connection filter with the text search', () => {
    const where = tagListWhere(projectId, 'pump', datasourceId);
    expect(where.projectId).toBe(projectId);
    expect(where.datasource).toBeDefined();
    expect(where.OR).toHaveLength(3);
  });
});
