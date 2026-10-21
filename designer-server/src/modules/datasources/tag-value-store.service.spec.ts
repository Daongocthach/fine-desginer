import { RedisService } from '../../database/redis.service';
import { TagValueStore } from './tag-value-store.service';

/** Redis stand-in: `reply` is what the lease script returns, undefined = unreachable. */
function setup(enabled = true) {
  const redis: {
    enabled: boolean;
    reply: boolean | undefined;
    run: jest.Mock<Promise<boolean | undefined>>;
  } = {
    enabled,
    reply: true,
    run: jest.fn(() => Promise.resolve(redis.reply)),
  };
  const store = new TagValueStore(redis as unknown as RedisService);
  return { redis, store };
}

describe('TagValueStore poll lease', () => {
  let now = 1_000_000;
  beforeEach(() => {
    now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => jest.restoreAllMocks());

  it('is always held when Redis is not configured', async () => {
    const { redis, store } = setup(false);
    await expect(store.claimPoll('ds', 5_000)).resolves.toBe(true);
    expect(redis.run).not.toHaveBeenCalled();
  });

  it('follows Redis while it answers', async () => {
    const { redis, store } = setup();
    await expect(store.claimPoll('ds', 5_000)).resolves.toBe(true);
    redis.reply = false;
    await expect(store.claimPoll('ds', 5_000)).resolves.toBe(false);
  });

  it('is not taken while Redis is unreachable', async () => {
    const { redis, store } = setup();
    redis.reply = undefined;
    await expect(store.claimPoll('ds', 5_000)).resolves.toBe(false);
  });

  it('is kept until its confirmed expiry when Redis goes away', async () => {
    const { redis, store } = setup();
    await store.claimPoll('ds', 5_000);
    redis.reply = undefined;

    now += 4_999;
    await expect(store.claimPoll('ds', 5_000)).resolves.toBe(true);
    now += 1;
    await expect(store.claimPoll('ds', 5_000)).resolves.toBe(false);
    // Not renewed by the failed claims: still lost.
    now -= 2_000;
    await expect(store.claimPoll('ds', 5_000)).resolves.toBe(false);
  });

  it('is not kept after another instance took it or it was released', async () => {
    const { redis, store } = setup();
    await store.claimPoll('ds', 5_000);
    redis.reply = false;
    await store.claimPoll('ds', 5_000);
    redis.reply = undefined;
    await expect(store.claimPoll('ds', 5_000)).resolves.toBe(false);

    redis.reply = true;
    await store.claimPoll('other', 5_000);
    await store.releasePoll('other');
    redis.reply = undefined;
    await expect(store.claimPoll('other', 5_000)).resolves.toBe(false);
  });
});
