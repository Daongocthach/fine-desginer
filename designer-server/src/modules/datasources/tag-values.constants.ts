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
 * Lease of the API instance that reads (or subscribes to) a datasource. The
 * holder renews it every poll interval; a crashed instance is replaced after
 * this long.
 */
export const TAG_POLL_LOCK_MS = 5_000;

/**
 * Most tag IDs one client may watch at once (HTTP request or WebSocket
 * subscription). Benchmarked for 1-2 clients at this size; many clients
 * watching this many tags overload the push loop (see bench:tag-values).
 */
export const MAX_WATCHED_TAGS = 100_000;

/** OPC UA subscription: how often the server publishes changes. */
export const OPC_UA_PUBLISHING_INTERVAL_MS = 250;
/** OPC UA monitored items: how often the server samples a value. */
export const OPC_UA_SAMPLING_INTERVAL_MS = 250;
/** Notifications per publish response; larger bursts arrive in several responses. */
export const OPC_UA_MAX_NOTIFICATIONS_PER_PUBLISH = 2_000;
/** Monitored items created per CreateMonitoredItems call, at most. */
export const OPC_UA_MAX_ITEMS_PER_CALL = 1_000;
/**
 * The reader marks a datasource "live" this long after each healthy cycle;
 * while live, stored values count as current however old their readAt is.
 */
export const TAG_LIVE_TTL_MS = 3 * TAG_POLL_INTERVAL_MS;
/** After a datasource refused a subscription, it is polled this long before trying again. */
export const OPC_UA_SUBSCRIPTION_RETRY_MS = 60_000;
/** Data changes of a subscription are written to the store in batches this often. */
export const TAG_CHANGE_FLUSH_MS = 50;
/**
 * The change log keeps about this many batches per datasource (several
 * seconds of changes); a reader that falls further behind reloads all values.
 */
export const TAG_CHANGE_LOG_LENGTH = 100;

/** WebSocket path (below the global /api prefix). */
export const TAG_VALUES_WS_PATH = '/api/tag-values/ws';
/** Changes are pushed to WebSocket clients this often. */
export const TAG_PUSH_INTERVAL_MS = 200;
/** Demand, project state and errors of WebSocket subscriptions are refreshed this often. */
export const TAG_PUSH_MAINTENANCE_MS = 1_000;
/**
 * A subscription without changes gets an empty delta this often, so clients
 * can tell "unchanged" from "connection stalled".
 */
export const TAG_PUSH_HEARTBEAT_MS = 2_000;
/** Tag metadata (addresses) of WebSocket subscriptions is re-checked this often. */
export const TAG_PUSH_METADATA_MS = 5_000;
/** A connection must authenticate this soon after it opened. */
export const TAG_WS_AUTH_TIMEOUT_MS = 5_000;
/** Sessions of open connections are re-validated (revocation, membership) this often. */
export const TAG_WS_REVALIDATE_MS = 60_000;
/** Deltas are skipped while this much is still queued for a slow client. */
export const TAG_WS_MAX_BUFFERED_BYTES = 4 * 1024 * 1024;
/** Largest client message (a subscription with 100k tag IDs is ~4 MB). */
export const TAG_WS_MAX_PAYLOAD_BYTES = 6 * 1024 * 1024;
/** Subscriptions per connection. */
export const TAG_WS_MAX_SUBSCRIPTIONS = 8;
