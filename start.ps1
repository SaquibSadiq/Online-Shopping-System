$ErrorActionPreference = "Stop"

$php = Get-Command php -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $php) {
    $candidates = Get-ChildItem -Path "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\PHP.PHP*" -Filter "php.exe" -Recurse -ErrorAction SilentlyContinue
    if ($candidates) {
        $php = $candidates[0].FullName
    }
}
if (-not $php) {
    throw "PHP not found. Install PHP 8.x (e.g. 'winget install PHP.PHP.8.3') or add php.exe to PATH."
}

$port = if ($env:PORT) { $env:PORT } else { "3000" }
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Online Shopping Management System (PHP Backend) starting at http://localhost:$port" -ForegroundColor Green
Write-Host "Database Driver: $(if ($env:DB_DRIVER) { $env:DB_DRIVER } else { 'oracle' }) (Oracle 11g XE default / MySQL supported)" -ForegroundColor Cyan
Write-Host "Using PHP: $php"
& $php -S "localhost:$port" (Join-Path $root "router.php")
