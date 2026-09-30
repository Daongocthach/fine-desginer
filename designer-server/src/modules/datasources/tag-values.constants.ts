/** How often the server re-reads the tags that clients are watching. */
export const TAG_POLL_INTERVAL_MS = 1_000;

/** Tags nobody has requested for this long are no longer polled. */
export const TAG_DEMAND_TTL_MS = 5_000;

/**
 * Safety net: stored readings older than this are read directly instead of
 * served (normally the collector refreshes them every interval).
 */
export const TAG_STALE_AFTER_MS = 10 * TAG_POLL_INTERVAL_MS;

/**
 * A failed PLC read is reported to clients, without per-request retries, this
 * long. The next successful poll clears it immediately.
 */
export const TAG_ERROR_TTL_MS = 10_000;

/** Stored values of a datasource nobody watches expire after this long. */
export const TAG_VALUES_TTL_MS = 60_000;
/** Cached tag metadata of a project is reloaded after this long. */
export const TAG_METADATA_TTL_MS = 5_000;
/** An unknown tag ID reloads a project's metadata at most this often. */
export const TAG_METADATA_MIN_RELOAD_MS = 1_000;
/** Metadata of projects nobody reads is dropped after this long. */
export const TAG_METADATA_IDLE_MS = 60_000;
/** Chunked OPC UA reads that run at the same time on one session. */
export const OPC_UA_READ_CONCURRENCY = 4;
/**
 * A poll claim is held this long at most, so a slow read is not repeated by
 * another API instance meanwhile, and a crashed instance does not stop polling.
 */
export const TAG_POLL_LOCK_MS = 15_000;
