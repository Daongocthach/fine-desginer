export interface SqlToken {
  value: string;
  kind: 'word' | 'quoted' | 'string' | 'symbol';
  offset: number;
  end: number;
  line: number;
}
export interface SqlStatement {
  statement: string;
  startLine: number;
  tokens: SqlToken[];
}
export class RuntimeSqlParseError extends Error {
  constructor(
    message: string,
    readonly statementIndex: number,
    readonly startLine: number,
  ) {
    super(message);
  }
}

/** Lex SQL rather than stripping comments with regex: delimiters in literals are data. */
export function tokenizeSql(sql: string): SqlStatement[] {
  const result: SqlStatement[] = [];
  let tokens: SqlToken[] = [],
    i = 0,
    line = 1,
    trigger = false,
    body = false,
    cases = 0;
  const fail = (message: string) => {
    throw new RuntimeSqlParseError(
      message,
      result.length,
      tokens[0]?.line ?? line,
    );
  };
  const finish = (end: number) => {
    if (tokens.length)
      result.push({
        statement: sql.slice(tokens[0].offset, end).trim(),
        startLine: tokens[0].line,
        tokens,
      });
    tokens = [];
    trigger = false;
    body = false;
    cases = 0;
  };
  while (i < sql.length) {
    const c = sql[i];
    if (c === '\0') fail('SQL cannot contain NUL');
    if (/\s/.test(c)) {
      if (c === '\n') line++;
      i++;
      continue;
    }
    if (sql.startsWith('--', i)) {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (sql.startsWith('/*', i)) {
      i += 2;
      while (i < sql.length && !sql.startsWith('*/', i)) {
        if (sql[i] === '\n') line++;
        i++;
      }
      if (i === sql.length) fail('Unterminated block comment');
      i += 2;
      continue;
    }
    const start = i,
      startLine = line;
    let value = '',
      kind: SqlToken['kind'] = 'symbol';
    if (["'", '"', '`', '['].includes(c)) {
      kind = c === "'" ? 'string' : 'quoted';
      const close = c === '[' ? ']' : c;
      i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === '\0') fail('SQL cannot contain NUL');
        if (sql[i] === close) {
          if (c !== '[' && sql[i + 1] === close) {
            value += close;
            i += 2;
            continue;
          }
          i++;
          closed = true;
          break;
        }
        if (sql[i] === '\n') line++;
        value += sql[i++];
      }
      if (!closed) fail('Unterminated quoted literal or identifier');
    } else if (/[\p{L}\p{N}_$]/u.test(c)) {
      kind = 'word';
      while (i < sql.length && /[\p{L}\p{N}_$]/u.test(sql[i]))
        value += sql[i++];
    } else {
      value = c;
      i++;
    }
    const token: SqlToken = {
      value,
      kind,
      offset: start,
      end: i,
      line: startLine,
    };
    if (kind === 'word') {
      const word = value.toUpperCase();
      const prefix =
        word === 'TRIGGER' && tokens.length <= 3
          ? tokens
              .filter((t) => t.kind === 'word')
              .map((t) => t.value.toUpperCase())
          : [];
      if (
        word === 'TRIGGER' &&
        prefix[0] === 'CREATE' &&
        prefix.slice(1).every((w) => ['TEMP', 'TEMPORARY'].includes(w))
      )
        trigger = true;
      if (trigger && word === 'BEGIN' && !body) body = true;
      else if (body && word === 'CASE') cases++;
      else if (body && word === 'END') {
        if (cases) cases--;
        else body = false;
      }
    }
    if (value === ';' && kind === 'symbol' && !body) finish(start);
    else tokens.push(token);
  }
  finish(sql.length);
  return result;
}
