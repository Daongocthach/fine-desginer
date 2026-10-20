import { McpDraftStore } from './mcp-drafts';

describe('McpDraftStore', () => {
  it('keeps one draft per user and screen', () => {
    const store = new McpDraftStore<string>();
    store.set('u1', 's1', 'a');
    store.set('u2', 's1', 'b');
    expect(store.get('u1', 's1')).toBe('a');
    expect(store.get('u2', 's1')).toBe('b');
    expect(store.delete('u1', 's1')).toBe(true);
    expect(store.get('u1', 's1')).toBeUndefined();
  });

  it('drops drafts not used within the TTL', () => {
    let now = 0;
    const store = new McpDraftStore<string>(1000, 10, () => now);
    store.set('u1', 's1', 'a');
    store.set('u1', 's2', 'b');
    now = 800;
    expect(store.get('u1', 's1')).toBe('a');
    now = 1500;
    expect(store.get('u1', 's1')).toBe('a');
    expect(store.get('u1', 's2')).toBeUndefined();
  });

  it('evicts the least recently used drafts of a user over the limit', () => {
    let now = 0;
    const store = new McpDraftStore<string>(10_000, 2, () => now);
    store.set('u1', 's1', 'a');
    now = 1;
    store.set('u1', 's2', 'b');
    now = 2;
    store.get('u1', 's1');
    now = 3;
    store.set('u1', 's3', 'c');
    store.set('u2', 's9', 'z');
    expect(store.get('u1', 's1')).toBe('a');
    expect(store.get('u1', 's2')).toBeUndefined();
    expect(store.get('u1', 's3')).toBe('c');
    expect(store.get('u2', 's9')).toBe('z');
  });
});
