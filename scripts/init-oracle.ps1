$ErrorActionPreference = "Stop"

$createUserSql = @"
DECLARE
    v_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_count FROM dba_users WHERE username = 'ONLINE_SHOPPING';
    IF v_count = 0 THEN
        EXECUTE IMMEDIATE 'CREATE USER online_shopping IDENTIFIED BY shopping123';
    ELSE
        EXECUTE IMMEDIATE 'ALTER USER online_shopping IDENTIFIED BY shopping123';
    END IF;
    EXECUTE IMMEDIATE 'GRANT CONNECT, RESOURCE, CREATE VIEW, UNLIMITED TABLESPACE TO online_shopping';
END;
/
EXIT;
"@

Write-Host "Creating/updating Oracle user online_shopping..."
$createUserSql | sqlplus -S / as sysdba

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$schemaPath = Join-Path $rootDir "sql\oracle_schema.sql"
$seedPath = Join-Path $rootDir "sql\oracle_seed.sql"

Write-Host "Applying Oracle schema..."
"WHENEVER SQLERROR EXIT SQL.SQLCODE`n@`"$schemaPath`"`nEXIT;" | sqlplus -S online_shopping/shopping123@XE
if ($LASTEXITCODE -ne 0) { throw "Schema execution failed with exit code $LASTEXITCODE" }

Write-Host "Seeding Oracle sample data..."
"WHENEVER SQLERROR EXIT SQL.SQLCODE`n@`"$seedPath`"`nEXIT;" | sqlplus -S online_shopping/shopping123@XE
if ($LASTEXITCODE -ne 0) { throw "Seed execution failed with exit code $LASTEXITCODE" }

Write-Host "Oracle XE database initialized successfully!"
