"""Oracle 11g XE database bridge using SQL*Plus (pure Python stdlib).

Connects directly to Oracle 11g XE without Node.js, XAMPP, PHP, or external
pip packages. Formats DBMS_SQL cursor results as clean JSON rows.
"""

from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any


def _load_dotenv() -> None:
    """Minimal .env loader (no third-party dependency required)."""
    env_path = Path(__file__).resolve().parent / ".env"
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


_load_dotenv()


def _find_sqlplus() -> str:
    configured = os.environ.get("SQLPLUS_BIN", "").strip()
    if configured:
        return configured
    found = shutil.which("sqlplus")
    if found:
        return found
    return r"C:\oraclexe\app\oracle\product\11.2.0\server\bin\sqlplus.exe"


ORACLE_CONN = os.environ.get("ORACLE_CONN", "online_shopping/shopping123@XE")
SQLPLUS_BIN = _find_sqlplus()

_BIND_RE = re.compile(r":([a-zA-Z_][a-zA-Z0-9_]*)")
_JSON_START = "__JSON_START__"
_JSON_END = "__JSON_END__"


def sql_literal(val: Any) -> str:
    """Safely convert a Python value into an Oracle SQL literal."""
    if val is None:
        return "NULL"
    if isinstance(val, bool):
        return "1" if val else "0"
    if isinstance(val, (int, float)):
        if not math.isfinite(val):
            raise ValueError("Invalid numeric parameter")
        return str(val)
    text = str(val).replace("'", "''").replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
    return f"'{text}'"


def bind_sql(sql: str, binds: dict[str, Any] | None = None) -> str:
    """Substitute named :bind placeholders with escaped Oracle SQL literals."""
    if not binds:
        return sql

    def _replace(match: re.Match[str]) -> str:
        name = match.group(1)
        if name not in binds:
            return match.group(0)
        return sql_literal(binds[name])

    return _BIND_RE.sub(_replace, sql)


def run_sqlplus(script: str, timeout: int = 30) -> str:
    """Execute a SQL/PL/SQL script through sqlplus.exe and return stdout."""
    full_script = "\n".join(
        [
            "SET ECHO OFF",
            "SET VERIFY OFF",
            "SET HEADING OFF",
            "SET FEEDBACK OFF",
            "SET PAGESIZE 0",
            "SET LINESIZE 32767",
            "SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED",
            "SET DEFINE OFF",
            "WHENEVER SQLERROR EXIT SQL.SQLCODE",
            script,
            "EXIT;",
        ]
    )

    result = subprocess.run(
        [SQLPLUS_BIN, "-S", ORACLE_CONN],
        input=full_script,
        text=True,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )

    if result.returncode != 0:
        err_text = f"{result.stdout}\n{result.stderr}".strip()
        raise RuntimeError(err_text or f"sqlplus exited with code {result.returncode}")

    return result.stdout.strip()


def query_rows(sql: str, binds: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Run a SELECT query and return rows as a list of lowercase-keyed dicts."""
    bound = bind_sql(sql, binds).strip().rstrip(";").strip()
    plsql = f"""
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
    RETURN '"' ||
      REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(p, '\\', '\\\\'), '"', '\\"'), CHR(13), ''), CHR(10), '\\n'), CHR(9), '\\t')
      || '"';
  END;
BEGIN
  c := DBMS_SQL.OPEN_CURSOR;
  DBMS_SQL.PARSE(c, {sql_literal(bound)}, DBMS_SQL.NATIVE);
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
  DBMS_OUTPUT.PUT_LINE('{_JSON_START}');
  WHILE DBMS_SQL.FETCH_ROWS(c) > 0 LOOP
    v_line := '{{';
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
    v_line := v_line || '}}';
    DBMS_OUTPUT.PUT_LINE(v_line);
  END LOOP;
  DBMS_OUTPUT.PUT_LINE('{_JSON_END}');
  DBMS_SQL.CLOSE_CURSOR(c);
END;
/"""

    out = run_sqlplus(plsql)
    start_idx = out.find(_JSON_START)
    end_idx = out.find(_JSON_END)
    if start_idx == -1 or end_idx == -1:
        return []
    body = out[start_idx + len(_JSON_START) : end_idx].strip()
    if not body:
        return []
    return [json.loads(line.strip()) for line in body.splitlines() if line.strip()]


def exec_plsql(plsql_block: str, binds: dict[str, Any] | None = None) -> str:
    """Execute a PL/SQL block with optional named binds and return raw stdout."""
    return run_sqlplus(bind_sql(plsql_block, binds))
