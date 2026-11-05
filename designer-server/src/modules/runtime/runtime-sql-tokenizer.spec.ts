import { guardSql, RuntimeSqlForbiddenError } from './runtime-sql-guard';
import { RuntimeSqlParseError, tokenizeSql } from './runtime-sql-tokenizer';

describe('runtime SQL tokenizer', () => {
  it('splits semicolons only outside strings, quoted identifiers and comments with source lines', () => {
    const sql = `-- heading;\nSELECT 'a;''b', "x;""y", \`z;\`\`q\`, [a;b]; /* ; */\n\nSELECT 2 -- ;\n; -- comment only\n/* end */`;
    const statements = tokenizeSql(sql);
    expect(statements).toHaveLength(2);
    expect(statements.map((s) => s.startLine)).toEqual([2, 4]);
    expect(statements[0].statement).toContain("'a;''b'");
    expect(statements[1].statement).toBe('SELECT 2 -- ;');
    expect(tokenizeSql(';; -- only\n/* comments */;')).toEqual([]);
  });
  it('keeps a CREATE TEMP TRIGGER body and CASE END in one statement', () => {
    const statements = tokenizeSql(
      `CREATE TABLE t (n);\nCREATE TEMP TRIGGER tr AFTER INSERT ON t BEGIN\n UPDATE t SET n = CASE WHEN new.n > 0 THEN 1 ELSE 0 END;\n INSERT INTO t VALUES ('END; BEGIN');\nEND;\nSELECT * FROM t;`,
    );
    expect(statements).toHaveLength(3);
    expect(statements[1].startLine).toBe(2);
    expect(statements[1].statement).toMatch(/INSERT INTO t VALUES.*\nEND$/);
    expect(statements[2].startLine).toBe(6);
  });
  it.each([
    "SELECT 'unterminated",
    'SELECT "unterminated',
    'SELECT 1; /* unterminated',
    'SELECT 1\0;',
  ])('reports malformed SQL %s', (sql) => {
    expect(() => tokenizeSql(sql)).toThrow(RuntimeSqlParseError);
  });
  it('keeps lexing long statements linear enough for the request size limit', () => {
    expect(
      tokenizeSql(`SELECT ${Array(10000).fill('1').join('+')};`),
    ).toHaveLength(1);
  });
});

describe('runtime SQL guard (mandatory on Node 22)', () => {
  it.each([
    "ATTACH DATABASE 'other.db' AS other",
    'DETACH other',
    'VACUUM',
    "VACUUM INTO 'copy.db'",
    'BEGIN',
    'BEGIN IMMEDIATE',
    'COMMIT',
    'END',
    'ROLLBACK',
    'SAVEPOINT x',
    'RELEASE x',
    'PRAGMA writable_schema=ON',
    'PRAGMA main.journal_mode=WAL',
    'PRAGMA user_version',
    'PRAGMA table_info = x',
    "SELECT load_extension('x')",
    'SELECT "load_extension"(\'x\')',
    "SELECT [load_extension]('x')",
    'UPDATE sqlite_master SET sql=NULL',
    'DELETE FROM main."sqlite_sequence"',
    "INSERT INTO 'sqlite_sequence' VALUES ('x',1)",
    'WITH x AS (SELECT 1) DELETE FROM sqlite_sequence',
    'CREATE TABLE "sqlite_bad" (n)',
    'CREATE INDEX sqlite_bad ON t(n)',
    'DROP TABLE sqlite_sequence',
    'ALTER TABLE t RENAME TO sqlite_bad',
    'CREATE TRIGGER tr AFTER INSERT ON t BEGIN DELETE FROM sqlite_sequence; END',
  ])('blocks %s', (sql) => {
    expect(() => guardSql(tokenizeSql(sql)[0])).toThrow(
      RuntimeSqlForbiddenError,
    );
  });
  it.each([
    'SELECT * FROM sqlite_master',
    "SELECT 'ATTACH; load_extension(' AS text",
    "SELECT replace('a','a','b')",
    'PRAGMA table_info(t)',
    'PRAGMA main."table_xinfo"(\'t\')',
    'PRAGMA table_list',
    'PRAGMA index_list(t)',
    'PRAGMA index_info(i)',
    'PRAGMA foreign_key_list(t)',
  ])('allows %s', (sql) => {
    expect(guardSql(tokenizeSql(sql)[0]).writes).toBe(false);
  });
});
