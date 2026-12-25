const { spawn } = require('child_process');

const ORACLE_CONN = process.env.ORACLE_CONN || 'online_shopping/shopping123@XE';
const SQLPLUS_BIN =
  process.env.SQLPLUS_BIN || 'C:\\oraclexe\\app\\oracle\\product\\11.2.0\\server\\bin\\sqlplus.exe';

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) throw new Error('Invalid numeric parameter');
    return String(val);
  }
  if (typeof val === 'boolean') return val ? '1' : '0';
  const s = String(val).replace(/'/g, "''").replace(/\r?\n/g, ' ');
  return `'${s}'`;
}

function bindSql(sql, binds = {}) {
  return sql.replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, (match, name) => {
    if (!(name in binds)) return match;
    return sqlLiteral(binds[name]);
  });
}

function runSqlPlus(script) {
  return new Promise((resolve, reject) => {
    const fullScript = [
      'SET ECHO OFF',
      'SET VERIFY OFF',
      'SET HEADING OFF',
      'SET FEEDBACK OFF',
      'SET PAGESIZE 0',
      'SET LINESIZE 32767',
      'SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED',
      'SET DEFINE OFF',
      'WHENEVER SQLERROR EXIT SQL.SQLCODE',
      script,
      'EXIT;'
    ].join('\n');

    const child = spawn(SQLPLUS_BIN, ['-S', ORACLE_CONN], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        const errText = (stdout + '\n' + stderr).trim();
        return reject(new Error(errText || `sqlplus exited with code ${code}`));
      }
      resolve(stdout.trim());
    });

    child.stdin.write(fullScript);
    child.stdin.end();
  });
}

async function queryRows(sql, binds = {}) {
  const bound = bindSql(sql, binds).trim().replace(/;+\s*$/, '');
  const plsql = `
DECLARE
  c        INTEGER;
  col_cnt  INTEGER;
  desc_t   DBMS_SQL.DESC_TAB;
  v_str    VARCHAR2(4000);
  v_num    NUMBER;
  v_date   DATE;
  v_rc     INTEGER;
  v_line   VARCHAR2(32767);
  FUNCTION esc(p IN VARCHAR2) RETURN VARCHAR2 IS
  BEGIN
    IF p IS NULL THEN RETURN 'null'; END IF;
    RETURN '"' || REPLACE(REPLACE(REPLACE(p, '\\', '\\\\'), '"', '\\"'), CHR(10), '\\n') || '"';
  END;
BEGIN
  c := DBMS_SQL.OPEN_CURSOR;
  DBMS_SQL.PARSE(c, ${sqlLiteral(bound)}, DBMS_SQL.NATIVE);
  DBMS_SQL.DESCRIBE_COLUMNS(c, col_cnt, desc_t);
  FOR i IN 1..col_cnt LOOP
    IF desc_t(i).col_type = 2 THEN
      DBMS_SQL.DEFINE_COLUMN(c, i, v_num);
    ELSIF desc_t(i).col_type = 12 THEN
      DBMS_SQL.DEFINE_COLUMN(c, i, v_date);
    ELSE
      DBMS_SQL.DEFINE_COLUMN(c, i, v_str, 4000);
    END IF;
  END LOOP;
  v_rc := DBMS_SQL.EXECUTE(c);
  DBMS_OUTPUT.PUT_LINE('__JSON_START__');
  WHILE DBMS_SQL.FETCH_ROWS(c) > 0 LOOP
    v_line := '{';
    FOR i IN 1..col_cnt LOOP
      IF i > 1 THEN v_line := v_line || ','; END IF;
      v_line := v_line || '"' || LOWER(desc_t(i).col_name) || '":';
      IF desc_t(i).col_type = 2 THEN
        DBMS_SQL.COLUMN_VALUE(c, i, v_num);
        IF v_num IS NULL THEN
          v_line := v_line || 'null';
        ELSE
          v_line := v_line || RTRIM(TO_CHAR(v_num, 'FM9999999999990.999999'), '.');
        END IF;
      ELSIF desc_t(i).col_type = 12 THEN
        DBMS_SQL.COLUMN_VALUE(c, i, v_date);
        IF v_date IS NULL THEN
          v_line := v_line || 'null';
        ELSE
          v_line := v_line || '"' || TO_CHAR(v_date, 'YYYY-MM-DD') || '"';
        END IF;
      ELSE
        DBMS_SQL.COLUMN_VALUE(c, i, v_str);
        v_line := v_line || esc(v_str);
      END IF;
    END LOOP;
    v_line := v_line || '}';
    DBMS_OUTPUT.PUT_LINE(v_line);
  END LOOP;
  DBMS_OUTPUT.PUT_LINE('__JSON_END__');
  DBMS_SQL.CLOSE_CURSOR(c);
END;
/`;

  const out = await runSqlPlus(plsql);
  const startIdx = out.indexOf('__JSON_START__');
  const endIdx = out.indexOf('__JSON_END__');
  if (startIdx === -1 || endIdx === -1) return [];
  const body = out.slice(startIdx + '__JSON_START__'.length, endIdx).trim();
  if (!body) return [];
  return body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

async function execPlsql(plsqlBlock, binds = {}) {
  const bound = bindSql(plsqlBlock, binds);
  return runSqlPlus(bound);
}

module.exports = {
  sqlLiteral,
  bindSql,
  runSqlPlus,
  queryRows,
  execPlsql
};
