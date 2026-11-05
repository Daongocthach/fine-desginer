import type { SqlStatement, SqlToken } from './runtime-sql-tokenizer';

export const READ_PRAGMAS = [
  'table_info',
  'table_xinfo',
  'table_list',
  'index_list',
  'index_info',
  'foreign_key_list',
];
const CONTROL = new Set([
  'ATTACH',
  'DETACH',
  'VACUUM',
  'BEGIN',
  'COMMIT',
  'END',
  'ROLLBACK',
  'SAVEPOINT',
  'RELEASE',
]);
const WRITE = new Set([
  'CREATE',
  'ALTER',
  'DROP',
  'INSERT',
  'REPLACE',
  'UPDATE',
  'DELETE',
  'REINDEX',
  'ANALYZE',
]);
const word = (token?: SqlToken) => token?.value.toUpperCase();
export class RuntimeSqlForbiddenError extends Error {}

/** Node 22 always uses this guard, independently of native authorizer availability. */
export function guardSql(statement: SqlStatement): {
  writes: boolean;
  dml: string | null;
  ddl: boolean;
} {
  const tokens = statement.tokens;
  let head = 0;
  if (word(tokens[0]) === 'EXPLAIN') {
    head++;
    if (word(tokens[head]) === 'QUERY') head += 2;
  }
  const command = word(tokens[head]);
  const ddl = ['CREATE', 'DROP', 'ALTER', 'REINDEX', 'ANALYZE'].includes(
    command ?? '',
  );
  let main = command,
    depth = 0;
  if (main === 'WITH')
    for (const t of tokens.slice(head + 1)) {
      if (t.value === '(' && t.kind === 'symbol') depth++;
      else if (t.value === ')' && t.kind === 'symbol') depth--;
      else if (
        !depth &&
        t.kind === 'word' &&
        ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'REPLACE'].includes(word(t)!)
      ) {
        main = word(t);
        break;
      }
    }
  const dml =
    tokens[0]?.value.toUpperCase() === 'EXPLAIN'
      ? null
      : ['INSERT', 'UPDATE', 'DELETE', 'REPLACE'].includes(main ?? '')
        ? main!
        : null;
  const deny = (message: string): never => {
    throw new RuntimeSqlForbiddenError(message);
  };
  if (CONTROL.has(command ?? '')) deny(`${command} is not allowed`);
  for (let i = 0; i < tokens.length; i++) {
    if (
      tokens[i].value.toLowerCase() === 'load_extension' &&
      tokens[i + 1]?.value === '('
    )
      deny('load_extension is not allowed');
  }
  if (command === 'PRAGMA') {
    let at = head + 1;
    if (tokens[at + 1]?.value === '.') at += 2;
    const name = tokens[at]?.value.toLowerCase();
    if (
      !READ_PRAGMAS.includes(name ?? '') ||
      tokens.some((t) => t.kind === 'symbol' && t.value === '=')
    )
      deny('Only schema-reading PRAGMA statements are allowed');
    return { writes: false, dml: null, ddl: false };
  }

  const writes = word(tokens[0]) !== 'EXPLAIN' && WRITE.has(main ?? '');
  // Find write targets, including CTEs and statements inside trigger bodies.
  const target = (index: number) => {
    if (['IF', 'NOT', 'EXISTS'].includes(word(tokens[index]) ?? '')) {
      while (['IF', 'NOT', 'EXISTS'].includes(word(tokens[index]) ?? ''))
        index++;
    }
    if (tokens[index + 1]?.value === '.') index += 2;
    const name = tokens[index]?.value;
    if (name?.toLowerCase().startsWith('sqlite_'))
      deny('Writing sqlite_* objects is not allowed');
  };
  for (let i = head; i < tokens.length; i++) {
    if (tokens[i].kind !== 'word') continue;
    const current = word(tokens[i])!;
    if (['INSERT', 'REPLACE', 'UPDATE', 'DELETE'].includes(current)) {
      let at = i + 1;
      if (word(tokens[at]) === 'OR') at += 2;
      if (['INTO', 'FROM'].includes(word(tokens[at]) ?? '')) at++;
      target(at);
    }
    if (['TABLE', 'INDEX', 'VIEW', 'TRIGGER'].includes(current) && ddl)
      target(i + 1);
    if (current === 'ON' && command === 'CREATE') target(i + 1);
    if (current === 'RENAME' && word(tokens[i + 1]) === 'TO') target(i + 2);
    if (['REINDEX', 'ANALYZE'].includes(current)) target(i + 1);
  }
  return { writes, dml, ddl };
}
