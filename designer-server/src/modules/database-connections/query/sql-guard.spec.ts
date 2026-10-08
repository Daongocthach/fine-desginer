import { checkReadOnlySql, maskSql, SQL_QUERY_MAX_LENGTH } from './sql-guard';

describe('checkReadOnlySql', () => {
  describe('accepts read-only SELECTs', () => {
    it.each([
      [
        'plain select',
        'SELECT id, name FROM batches ORDER BY id DESC',
        'POSTGRESQL',
      ],
      [
        'CTE',
        'WITH last AS (SELECT * FROM batches) SELECT * FROM last',
        'POSTGRESQL',
      ],
      ['parenthesized', '(SELECT 1) UNION (SELECT 2)', 'MYSQL'],
      [
        'keyword inside a string',
        "SELECT * FROM log WHERE message = 'DELETE FROM users; DROP TABLE x'",
        'POSTGRESQL',
      ],
      [
        'keyword inside a quoted identifier',
        'SELECT "update", "set" FROM t',
        'POSTGRESQL',
      ],
      [
        'quoted function name that is allowed',
        'SELECT "lower"("Name"), "pg_sleep" FROM t',
        'POSTGRESQL',
      ],
      [
        'keyword in a MySQL backtick identifier',
        'SELECT `delete` FROM t',
        'MYSQL',
      ],
      [
        'keyword in a SQL Server bracket identifier',
        'SELECT [insert] FROM t',
        'SQL_SERVER',
      ],
      [
        'keyword inside comments',
        'SELECT 1 -- delete everything\n/* drop table */',
        'POSTGRESQL',
      ],
      [
        'dollar-quoted text',
        'SELECT $tag$ DROP TABLE x; $tag$ AS t',
        'POSTGRESQL',
      ],
      ['escaped quote', "SELECT 'it''s; DELETE' AS t", 'SQL_SERVER'],
      ['MySQL backslash escape', "SELECT 'a\\'; DELETE FROM t' AS x", 'MYSQL'],
      ['SQL Server TOP', 'SELECT TOP 10 * FROM dbo.Batches', 'SQL_SERVER'],
      [
        'column names containing keywords',
        'SELECT updated_at, created_by, deleted FROM t',
        'POSTGRESQL',
      ],
    ] as const)('%s', (_label, sql, type) => {
      expect(checkReadOnlySql(sql, type)).toMatchObject({ ok: true });
    });

    it('drops trailing semicolons and comments from the executed text', () => {
      expect(checkReadOnlySql('  SELECT 1 ;  -- done\n', 'POSTGRESQL')).toEqual(
        { ok: true, sql: 'SELECT 1' },
      );
      expect(checkReadOnlySql('-- header\nSELECT 1;;', 'MYSQL')).toEqual({
        ok: true,
        sql: 'SELECT 1',
      });
    });
  });

  describe('rejects', () => {
    it.each([
      ['empty', '  ;  -- nothing', 'POSTGRESQL', 'EMPTY'],
      ['DML', 'DELETE FROM batches', 'POSTGRESQL', 'NOT_SELECT'],
      [
        'second statement',
        'SELECT 1; DROP TABLE batches',
        'POSTGRESQL',
        'MULTIPLE_STATEMENTS',
      ],
      [
        'second statement after a string',
        "SELECT ';'; DELETE FROM t",
        'MYSQL',
        'MULTIPLE_STATEMENTS',
      ],
      [
        'data-modifying CTE',
        'WITH gone AS (DELETE FROM t RETURNING *) SELECT * FROM gone',
        'POSTGRESQL',
        'FORBIDDEN_KEYWORD',
      ],
      [
        'SELECT INTO',
        'SELECT * INTO backup FROM batches',
        'SQL_SERVER',
        'FORBIDDEN_KEYWORD',
      ],
      [
        'INTO OUTFILE',
        "SELECT * FROM t INTO OUTFILE '/tmp/x'",
        'MYSQL',
        'FORBIDDEN_KEYWORD',
      ],
      [
        'FOR UPDATE',
        'SELECT * FROM t FOR UPDATE',
        'POSTGRESQL',
        'FORBIDDEN_KEYWORD',
      ],
      [
        'FOR SHARE',
        'SELECT * FROM t FOR SHARE',
        'POSTGRESQL',
        'FORBIDDEN_KEYWORD',
      ],
      [
        'LOCK IN SHARE MODE',
        'SELECT * FROM t LOCK IN SHARE MODE',
        'MYSQL',
        'FORBIDDEN_KEYWORD',
      ],
      [
        'T-SQL batch without semicolon',
        'SELECT 1 DELETE FROM t',
        'SQL_SERVER',
        'FORBIDDEN_KEYWORD',
      ],
      [
        'T-SQL EXEC',
        'SELECT 1 EXEC xp_cmdshell',
        'SQL_SERVER',
        'FORBIDDEN_KEYWORD',
      ],
      [
        'WAITFOR',
        "SELECT 1 WAITFOR DELAY '00:01'",
        'SQL_SERVER',
        'FORBIDDEN_KEYWORD',
      ],
      ['pg_sleep', 'SELECT pg_sleep(60)', 'POSTGRESQL', 'FORBIDDEN_FUNCTION'],
      [
        'pg_terminate_backend',
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity',
        'POSTGRESQL',
        'FORBIDDEN_FUNCTION',
      ],
      [
        'pg_read_file',
        "SELECT pg_read_file('/etc/passwd')",
        'POSTGRESQL',
        'FORBIDDEN_FUNCTION',
      ],
      [
        'dblink',
        "SELECT * FROM dblink('host=x', 'select 1') AS t(a int)",
        'POSTGRESQL',
        'FORBIDDEN_FUNCTION',
      ],
      ['MySQL SLEEP', 'SELECT SLEEP(10)', 'MYSQL', 'FORBIDDEN_FUNCTION'],
      [
        'MySQL LOAD_FILE',
        "SELECT LOAD_FILE('/etc/passwd')",
        'MYSQL',
        'FORBIDDEN_FUNCTION',
      ],
      [
        'OPENROWSET',
        "SELECT * FROM OPENROWSET('SQLNCLI', 'x', 'y')",
        'SQL_SERVER',
        'FORBIDDEN_FUNCTION',
      ],
      [
        'quoted pg_sleep',
        'SELECT "pg_sleep"(1)',
        'POSTGRESQL',
        'FORBIDDEN_FUNCTION',
      ],
      [
        'quoted pg_read_file with schema and blank',
        `SELECT pg_catalog."pg_read_file" /* x */ ('/etc/passwd')`,
        'POSTGRESQL',
        'FORBIDDEN_FUNCTION',
      ],
      [
        'unicode-escaped identifier call',
        'SELECT U&"pg\\0073leep"(1)',
        'POSTGRESQL',
        'FORBIDDEN_FUNCTION',
      ],
      [
        'MySQL backtick SLEEP',
        'SELECT `sleep`(5)',
        'MYSQL',
        'FORBIDDEN_FUNCTION',
      ],
      [
        'SQL Server bracket function',
        "SELECT * FROM [OPENROWSET]('SQLNCLI', 'x', 'y')",
        'SQL_SERVER',
        'FORBIDDEN_FUNCTION',
      ],
      ['unterminated string', "SELECT 'oops", 'POSTGRESQL', 'UNTERMINATED'],
      [
        'unterminated comment',
        'SELECT 1 /* oops',
        'POSTGRESQL',
        'UNTERMINATED',
      ],
      [
        'MySQL executable comment',
        'SELECT 1 /*!50000 , SLEEP(5) */',
        'MYSQL',
        'UNTERMINATED',
      ],
    ] as const)('%s', (_label, sql, type, reason) => {
      expect(checkReadOnlySql(sql, type)).toMatchObject({ ok: false, reason });
    });

    it('rejects queries over the length limit', () => {
      const sql = `SELECT '${'x'.repeat(SQL_QUERY_MAX_LENGTH)}'`;
      expect(checkReadOnlySql(sql, 'POSTGRESQL')).toMatchObject({
        ok: false,
        reason: 'TOO_LONG',
      });
    });

    it('does not treat MySQL "--" without a blank as a comment', () => {
      // In MySQL, `1 --1` is `1 - -1`: the rest of the line is SQL, so it is checked.
      expect(checkReadOnlySql('SELECT 1 --SLEEP(5)', 'MYSQL')).toMatchObject({
        ok: false,
        reason: 'FORBIDDEN_FUNCTION',
      });
      expect(checkReadOnlySql('SELECT 1 -- SLEEP(5)', 'MYSQL')).toMatchObject({
        ok: true,
      });
    });
  });
});

describe('maskSql', () => {
  it('keeps the length of the input', () => {
    const sql = 'SELECT \'a;b\', "c" /* x */ -- y\nFROM t';
    expect(maskSql(sql, 'POSTGRESQL')).toHaveLength(sql.length);
  });

  it('handles nested block comments in PostgreSQL and SQL Server', () => {
    expect(
      checkReadOnlySql('SELECT 1 /* a /* DELETE */ b */', 'POSTGRESQL'),
    ).toMatchObject({ ok: true });
    expect(
      checkReadOnlySql('SELECT 1 /* a /* b */ DELETE */', 'SQL_SERVER'),
    ).toMatchObject({ ok: true });
  });
});
