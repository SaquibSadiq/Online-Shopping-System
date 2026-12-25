<?php
/**
 * Online Shopping Management System — Dual-Driver PHP Database Bridge.
 *
 * Supports:
 *   - oracle (default): Oracle 11g XE via SQL*Plus bridge (zero OCI8 DLL setup)
 *   - mysql           : MySQL / MariaDB (InnoDB) via standard PHP PDO
 *
 * Configure via environment variables or a local .env file (see .env.example).
 */

declare(strict_types=1);

function osms_load_dotenv(): void {
    $envFile = __DIR__ . DIRECTORY_SEPARATOR . '.env';
    if (!is_file($envFile)) {
        return;
    }
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }
    foreach ($lines as $rawLine) {
        $line = trim($rawLine);
        if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
            continue;
        }
        [$key, $val] = explode('=', $line, 2);
        $key = trim($key);
        $val = trim($val, " \t\n\r\0\x0B\"'");
        if ($key !== '' && getenv($key) === false) {
            putenv("$key=$val");
            $_ENV[$key] = $val;
        }
    }
}

osms_load_dotenv();

function osms_env(string $key, string $default = ''): string {
    $val = getenv($key);
    if ($val === false || trim($val) === '') {
        return $default;
    }
    return trim($val);
}

function osms_db_driver(): string {
    return strtolower(osms_env('DB_DRIVER', 'oracle'));
}

function osms_find_sqlplus(): string {
    $configured = osms_env('SQLPLUS_BIN');
    if ($configured !== '') {
        return $configured;
    }
    $fallback = 'C:\\oraclexe\\app\\oracle\\product\\11.2.0\\server\\bin\\sqlplus.exe';
    if (is_file($fallback)) {
        return $fallback;
    }
    return 'sqlplus';
}

/* =========================================================================
 * Oracle 11g XE Bridge (SQL*Plus + DBMS_SQL JSON Serializer)
 * ========================================================================= */

function sql_literal(mixed $val): string {
    if ($val === null) {
        return 'NULL';
    }
    if (is_bool($val)) {
        return $val ? '1' : '0';
    }
    if (is_int($val) || is_float($val)) {
        if (!is_finite((float)$val)) {
            throw new RuntimeException('Invalid numeric parameter');
        }
        return (string)$val;
    }
    $s = str_replace(["\r\n", "\n", "\r"], ' ', (string)$val);
    $s = str_replace("'", "''", $s);
    return "'$s'";
}

function bind_sql(string $sql, array $binds = []): string {
    if (empty($binds)) {
        return $sql;
    }
    return (string)preg_replace_callback('/:([a-zA-Z_][a-zA-Z0-9_]*)/', function (array $m) use ($binds): string {
        $name = $m[1];
        if (!array_key_exists($name, $binds)) {
            return $m[0];
        }
        return sql_literal($binds[$name]);
    }, $sql);
}

function oracle_run_sqlplus(string $script): string {
    $sqlplus = osms_find_sqlplus();
    $conn = osms_env('ORACLE_CONN', 'online_shopping/shopping123@XE');

    $fullScript = implode("\n", [
        'SET ECHO OFF',
        'SET VERIFY OFF',
        'SET HEADING OFF',
        'SET FEEDBACK OFF',
        'SET PAGESIZE 0',
        'SET LINESIZE 32767',
        'SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED',
        'SET DEFINE OFF',
        'WHENEVER SQLERROR EXIT SQL.SQLCODE',
        $script,
        'EXIT;',
    ]) . "\n";

    $descriptors = [
        0 => ['pipe', 'r'],
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w'],
    ];

    $cmd = escapeshellarg($sqlplus) . ' -S ' . escapeshellarg($conn);
    $process = proc_open($cmd, $descriptors, $pipes);
    if (!is_resource($process)) {
        throw new RuntimeException('Failed to launch sqlplus. Check SQLPLUS_BIN and Oracle XE service.');
    }

    fwrite($pipes[0], $fullScript);
    fclose($pipes[0]);

    $stdout = stream_get_contents($pipes[1]) ?: '';
    fclose($pipes[1]);
    $stderr = stream_get_contents($pipes[2]) ?: '';
    fclose($pipes[2]);

    $exitCode = proc_close($process);
    if ($exitCode !== 0) {
        $err = trim($stdout . "\n" . $stderr);
        throw new RuntimeException($err !== '' ? $err : "sqlplus exited with code $exitCode");
    }

    return trim($stdout);
}

function oracle_query_rows(string $sql, array $binds = []): array {
    $bound = rtrim(trim(bind_sql($sql, $binds)), ';');
    $boundLiteral = sql_literal($bound);

    $plsql = <<<PLSQL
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
  DBMS_SQL.PARSE(c, {$boundLiteral}, DBMS_SQL.NATIVE);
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
/
PLSQL;

    $out = oracle_run_sqlplus($plsql);
    $startIdx = strpos($out, '__JSON_START__');
    $endIdx = strpos($out, '__JSON_END__');
    if ($startIdx === false || $endIdx === false) {
        return [];
    }
    $body = trim(substr($out, $startIdx + strlen('__JSON_START__'), $endIdx - ($startIdx + strlen('__JSON_START__'))));
    if ($body === '') {
        return [];
    }
    $rows = [];
    foreach (preg_split('/\r?\n/', $body) ?: [] as $line) {
        $line = trim($line);
        if ($line !== '') {
            $decoded = json_decode($line, true);
            if (is_array($decoded)) {
                $rows[] = $decoded;
            }
        }
    }
    return $rows;
}

function oracle_exec_plsql(string $plsqlBlock, array $binds = []): string {
    return oracle_run_sqlplus(bind_sql($plsqlBlock, $binds));
}

/* =========================================================================
 * MySQL (InnoDB) Bridge via Standard PHP PDO
 * ========================================================================= */

function mysql_pdo(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $host = osms_env('MYSQL_HOST', '127.0.0.1');
    $port = osms_env('MYSQL_PORT', '3306');
    $db = osms_env('MYSQL_DB', 'online_shopping');
    $user = osms_env('MYSQL_USER', 'root');
    $pass = osms_env('MYSQL_PASSWORD', '');
    $dsn = "mysql:host=$host;port=$port;dbname=$db;charset=utf8mb4";
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function mysql_query_rows(string $sql, array $binds = []): array {
    $stmt = mysql_pdo()->prepare($sql);
    $stmt->execute($binds);
    $rows = $stmt->fetchAll();
    return array_map(static function (array $row): array {
        $lower = [];
        foreach ($row as $k => $v) {
            $lower[strtolower((string)$k)] = is_numeric($v) && !str_contains((string)$k, 'phone') ? ($v + 0) : $v;
        }
        return $lower;
    }, $rows);
}

/* =========================================================================
 * Unified Error Formatting
 * ========================================================================= */

function friendly_db_error(Throwable $err): string {
    $msg = $err->getMessage() ?: 'Database error';
    if (str_contains($msg, 'Not enough stock available')) {
        return 'Not enough stock available';
    }
    if (str_contains($msg, 'ORA-00001') || str_contains($msg, 'Duplicate entry')) {
        return 'Record already exists (unique constraint violated)';
    }
    if (str_contains($msg, 'ORA-02290') || str_contains($msg, 'Check constraint')) {
        return 'Invalid value (check constraint violated)';
    }
    if (str_contains($msg, 'ORA-02291') || str_contains($msg, 'ORA-02292') || str_contains($msg, 'foreign key constraint')) {
        return 'Referenced record constraint violation';
    }
    foreach (preg_split('/\r?\n/', $msg) ?: [] as $line) {
        if (str_contains($line, 'ORA-')) {
            return trim($line);
        }
    }
    $first = preg_split('/\r?\n/', $msg)[0] ?? 'Database error';
    return trim($first);
}
