import { DatabaseType } from '../database-connections.constants';

/**
 * Syntactic check of a DATA_TABLE query. This is the second line of defence:
 * the query always runs in a read-only transaction (PostgreSQL, MySQL) or in a
 * transaction that is rolled back (SQL Server), with a row cap and a timeout.
 *
 * The check is deliberately strict: literals, quoted identifiers and comments
 * are blanked out, then the query must be one SELECT (or WITH … SELECT) that
 * contains no statement keyword or side-effect function anywhere.
 */
export const SQL_QUERY_MAX_LENGTH = 10_000;

export type SqlGuardReason =
  | 'EMPTY'
  | 'TOO_LONG'
  | 'UNTERMINATED'
  | 'MULTIPLE_STATEMENTS'
  | 'NOT_SELECT'
  | 'FORBIDDEN_KEYWORD'
  | 'FORBIDDEN_FUNCTION';

export type SqlGuardResult =
  | { ok: true; sql: string }
  | { ok: false; reason: SqlGuardReason; detail?: string };

/** Statement keywords that never belong in a read-only SELECT. */
const FORBIDDEN_KEYWORDS = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'MERGE',
  'UPSERT',
  'DROP',
  'ALTER',
  'CREATE',
  'TRUNCATE',
  'RENAME',
  'GRANT',
  'REVOKE',
  'DENY',
  'EXEC',
  'EXECUTE',
  'CALL',
  'DO',
  'COMMIT',
  'ROLLBACK',
  'SAVEPOINT',
  'BEGIN',
  'START',
  'SET',
  'RESET',
  'DECLARE',
  'PREPARE',
  'DEALLOCATE',
  'LOCK',
  'UNLOCK',
  'COPY',
  'LOAD',
  'HANDLER',
  'VACUUM',
  'REINDEX',
  'CLUSTER',
  'REFRESH',
  'LISTEN',
  'NOTIFY',
  'KILL',
  'SHUTDOWN',
  'WAITFOR',
  'BACKUP',
  'RESTORE',
  'DBCC',
  'BULK',
  'INTO',
  'OUTFILE',
  'DUMPFILE',
] as const;

/** Functions with side effects, file/network access or long blocking. */
const FORBIDDEN_FUNCTIONS = [
  // PostgreSQL
  'pg_sleep',
  'pg_sleep_for',
  'pg_sleep_until',
  'pg_terminate_backend',
  'pg_cancel_backend',
  'pg_reload_conf',
  'pg_rotate_logfile',
  'pg_read_file',
  'pg_read_binary_file',
  'pg_ls_dir',
  'pg_stat_file',
  'pg_advisory_lock',
  'pg_advisory_xact_lock',
  'pg_try_advisory_lock',
  'pg_notify',
  'set_config',
  'nextval',
  'setval',
  'dblink',
  'dblink_exec',
  'lo_import',
  'lo_export',
  'lo_unlink',
  'query_to_xml',
  'query_to_json',
  // MySQL
  'sleep',
  'benchmark',
  'load_file',
  'get_lock',
  'release_lock',
  'release_all_locks',
  // SQL Server
  'openrowset',
  'openquery',
  'opendatasource',
  'openxml',
  'xp_cmdshell',
] as const;

const KEYWORD_RE = new RegExp(`\\b(${FORBIDDEN_KEYWORDS.join('|')})\\b`, 'i');
const FUNCTION_RE = new RegExp(
  `\\b(${FORBIDDEN_FUNCTIONS.join('|')}|lo_\\w+|dblink\\w*|xp_\\w+|sp_\\w+)\\s*\\(`,
  'i',
);
/** Row locking clauses: FOR UPDATE is caught by UPDATE, these are not. */
const LOCKING_RE = /\bFOR\s+(NO\s+KEY\s+UPDATE|KEY\s+SHARE|SHARE|UPDATE)\b/i;

/**
 * Blanks out string literals, quoted identifiers and comments so the keyword
 * checks only see SQL syntax. The result has the same length as the input
 * (positions map 1:1). Returns null for an unterminated token.
 */
export function maskSql(sql: string, type: DatabaseType): string | null {
  return scanSql(sql, type)?.masked ?? null;
}

/** A quoted identifier ("name", `name`, [name]) found while masking. */
interface QuotedIdentifier {
  /** Unescaped name between the quotes. */
  name: string;
  /** Index just past the closing quote. */
  end: number;
  /** PostgreSQL U&"…" identifier: escapes can spell any name. */
  unicode: boolean;
}

function scanSql(
  sql: string,
  type: DatabaseType,
): { masked: string; identifiers: QuotedIdentifier[] } | null {
  const identifiers: QuotedIdentifier[] = [];
  const out = sql.split('');
  const blank = (from: number, to: number, fill = ' ') => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = fill;
  };
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];

    // -- line comment (MySQL needs a blank after it); # line comment (MySQL)
    const dashComment =
      ch === '-' &&
      next === '-' &&
      (type !== 'MYSQL' || i + 2 >= n || /\s/.test(sql[i + 2]));
    if (dashComment || (ch === '#' && type === 'MYSQL')) {
      const end = sql.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      blank(i, stop);
      i = stop;
      continue;
    }

    // /* block comment */ (PostgreSQL and SQL Server nest them)
    if (ch === '/' && next === '*') {
      // MySQL executes /*! … */ version comments: never allow them.
      if (type === 'MYSQL' && (sql[i + 2] === '!' || sql[i + 2] === '+'))
        return null;
      let depth = 1;
      let j = i + 2;
      while (j < n && depth > 0) {
        if (sql[j] === '*' && sql[j + 1] === '/') {
          depth--;
          j += 2;
        } else if (type !== 'MYSQL' && sql[j] === '/' && sql[j + 1] === '*') {
          depth++;
          j += 2;
        } else {
          j++;
        }
      }
      if (depth > 0) return null;
      blank(i, j);
      i = j;
      continue;
    }

    // PostgreSQL dollar-quoted string: $tag$ … $tag$
    if (type === 'POSTGRESQL' && ch === '$') {
      const tag = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if (tag) {
        const end = sql.indexOf(tag[0], i + tag[0].length);
        if (end === -1) return null;
        const stop = end + tag[0].length;
        blank(i, stop);
        out[i] = "'";
        out[stop - 1] = "'";
        i = stop;
        continue;
      }
    }

    // Quoted strings and identifiers
    const closer =
      ch === "'"
        ? "'"
        : ch === '"'
          ? '"'
          : ch === '`' && type === 'MYSQL'
            ? '`'
            : ch === '[' && type === 'SQL_SERVER'
              ? ']'
              : null;
    if (closer) {
      // Backslash escapes: MySQL strings, PostgreSQL E'…' strings.
      const backslash =
        (type === 'MYSQL' && (ch === "'" || ch === '"')) ||
        (type === 'POSTGRESQL' && ch === "'" && /[eE]/.test(sql[i - 1] ?? ''));
      let j = i + 1;
      let closed = false;
      while (j < n) {
        if (backslash && sql[j] === '\\') {
          j += 2;
          continue;
        }
        if (sql[j] === closer) {
          // Doubled closer is an escaped closer.
          if (sql[j + 1] === closer) {
            j += 2;
            continue;
          }
          closed = true;
          break;
        }
        j++;
      }
      if (!closed) return null;
      // Strings keep their quotes; identifiers become a neutral word.
      if (closer === "'") {
        blank(i + 1, j);
      } else {
        identifiers.push({
          name: sql
            .slice(i + 1, j)
            .split(closer + closer)
            .join(closer),
          end: j + 1,
          unicode: type === 'POSTGRESQL' && /^[uU]&$/.test(sql.slice(i - 2, i)),
        });
        blank(i, j + 1, 'q');
      }
      i = j + 1;
      continue;
    }

    i++;
  }
  return { masked: out.join(''), identifiers };
}

const FUNCTION_NAME_RE = new RegExp(
  `^(${FORBIDDEN_FUNCTIONS.join('|')}|lo_\\w+|dblink\\w*|xp_\\w+|sp_\\w+)$`,
  'i',
);

/**
 * Quoted identifiers are blanked by the mask, so `"pg_sleep"(1)` would slip
 * past FUNCTION_RE. Checks every quoted identifier that is called like a
 * function. Comparison is case-insensitive on purpose (stricter than the
 * database). U&"…" identifiers can hide any name, so calling one is refused.
 */
function forbiddenQuotedCall(
  masked: string,
  identifiers: QuotedIdentifier[],
): string | null {
  for (const id of identifiers) {
    let k = id.end;
    while (k < masked.length && /\s/.test(masked[k])) k++;
    if (masked[k] !== '(') continue;
    const name = id.name.trim();
    if (id.unicode) return name.toLowerCase();
    if (FUNCTION_NAME_RE.test(name)) return name.toLowerCase();
  }
  return null;
}

export function checkReadOnlySql(
  raw: string,
  type: DatabaseType,
): SqlGuardResult {
  if (raw.length > SQL_QUERY_MAX_LENGTH)
    return { ok: false, reason: 'TOO_LONG' };

  const scanned = scanSql(raw, type);
  if (scanned === null) return { ok: false, reason: 'UNTERMINATED' };
  const { masked, identifiers } = scanned;

  // Leading/trailing blanks, comments and trailing semicolons are dropped.
  let end = masked.length - 1;
  while (end >= 0 && (/\s/.test(masked[end]) || masked[end] === ';')) end--;
  let start = 0;
  while (start <= end && /\s/.test(masked[start])) start++;
  if (start > end) return { ok: false, reason: 'EMPTY' };

  const body = masked.slice(start, end + 1);
  if (body.includes(';')) return { ok: false, reason: 'MULTIPLE_STATEMENTS' };

  const first = /^[(\s]*([A-Za-z]+)/.exec(body)?.[1]?.toUpperCase();
  if (first !== 'SELECT' && first !== 'WITH')
    return { ok: false, reason: 'NOT_SELECT' };

  const keyword = KEYWORD_RE.exec(body);
  if (keyword)
    return {
      ok: false,
      reason: 'FORBIDDEN_KEYWORD',
      detail: keyword[1].toUpperCase(),
    };
  const locking = LOCKING_RE.exec(body);
  if (locking)
    return {
      ok: false,
      reason: 'FORBIDDEN_KEYWORD',
      detail: `FOR ${locking[1].toUpperCase()}`,
    };
  const fn = FUNCTION_RE.exec(body);
  if (fn)
    return {
      ok: false,
      reason: 'FORBIDDEN_FUNCTION',
      detail: fn[1].toLowerCase(),
    };
  const quotedFn = forbiddenQuotedCall(masked, identifiers);
  if (quotedFn !== null)
    return { ok: false, reason: 'FORBIDDEN_FUNCTION', detail: quotedFn };

  return { ok: true, sql: raw.slice(start, end + 1) };
}

export const SQL_GUARD_MESSAGES: Record<SqlGuardReason, string> = {
  EMPTY: 'The query is empty',
  TOO_LONG: `The query is longer than ${SQL_QUERY_MAX_LENGTH} characters`,
  UNTERMINATED: 'The query has an unterminated string, identifier or comment',
  MULTIPLE_STATEMENTS: 'Only one statement is allowed',
  NOT_SELECT: 'Only SELECT queries are allowed',
  FORBIDDEN_KEYWORD:
    'The query contains a keyword that is not allowed in a read-only SELECT',
  FORBIDDEN_FUNCTION: 'The query calls a function that is not allowed',
};
