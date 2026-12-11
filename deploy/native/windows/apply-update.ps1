<#
.SYNOPSIS
  Applies a code-only update (made by deploy/native/windows/build-update.sh) to a native
  Windows install: backs up the database and the current code, replaces server/web/scripts,
  then re-runs setup-native.ps1 (migrations, service configs, restart, health check).
  Data (database, uploads, storage, .env) is kept.
#>
param(
  [Parameter(Mandatory = $true)][string]$PackageDir,
  [string]$AppDir = "$env:ProgramFiles\FineDesign",
  [string]$DataDir = "$env:ProgramData\FineDesign"
)

$ErrorActionPreference = "Stop"
$NewApp = Join-Path $PackageDir "app"
$LogDir = Join-Path $DataDir "logs"
$EnvFile = Join-Path $DataDir ".env"
$PgBin = Join-Path $AppDir "runtime\postgres\bin"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupDir = Join-Path $DataDir "backups\pre-update-$stamp"

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
Start-Transcript -Path (Join-Path $LogDir "update-$stamp.log") -Append | Out-Null

trap {
  Write-Host ""
  Write-Host "CAP NHAT THAT BAI: $_" -ForegroundColor Red
  Write-Host $_.ScriptStackTrace
  Write-Host "Log: $LogDir\update-$stamp.log"
  if (Test-Path (Join-Path $backupDir "code")) {
    Write-Host "Code cu da sao luu tai: $backupDir\code (database: $backupDir\database.dump)"
  }
  try { Stop-Transcript | Out-Null } catch {}
  exit 1
}

function Step([string]$Msg) { Write-Host ""; Write-Host "==> $Msg" -ForegroundColor Cyan }
function Read-EnvMap([string]$Path) {
  $map = @{}
  if (-not (Test-Path $Path)) { return $map }
  foreach ($line in Get-Content $Path) {
    $trim = $line.Trim()
    if (-not $trim -or $trim.StartsWith("#")) { continue }
    $idx = $trim.IndexOf("=")
    if ($idx -lt 1) { continue }
    $map[$trim.Substring(0, $idx).Trim()] = $trim.Substring($idx + 1).Trim().Trim('"')
  }
  return $map
}
function Stop-ServiceSafe([string]$Name) {
  $svc = Get-Service -Name $Name -ErrorAction SilentlyContinue
  if ($svc -and $svc.Status -ne "Stopped") {
    Stop-Service -Name $Name -Force -ErrorAction SilentlyContinue
    $svc.WaitForStatus("Stopped", [TimeSpan]::FromSeconds(30))
  }
}

# 0. Checks
Step "Kiem tra goi cap nhat va ban cai FineDesign"
if (-not (Test-Path (Join-Path $AppDir "runtime\node\node.exe")) -or -not (Test-Path $EnvFile)) {
  throw "Chua cai FineDesign tai $AppDir. Hay cai file FineDesign-...-win-x64.exe truoc."
}
if (-not (Test-Path (Join-Path $NewApp "server\dist\main.js"))) { throw "Goi cap nhat thieu app\server\dist\main.js." }
$newHash = (Get-Content (Join-Path $NewApp "server\.deps-hash") -Raw).Trim()
$curHashFile = Join-Path $AppDir "server\.deps-hash"
if (Test-Path $curHashFile) {
  if ((Get-Content $curHashFile -Raw).Trim() -ne $newHash) {
    throw "Ban cap nhat nay dung thu vien (node_modules) khac voi ban dang cai. Can cai file .exe moi thay vi goi cap nhat."
  }
} else {
  Write-Host "  (ban cai chua co .deps-hash: bo qua kiem tra thu vien)" -ForegroundColor Yellow
}
$build = (Get-Content (Join-Path $NewApp "BUILD.txt") -Raw).Trim()
Write-Host "  Ban cap nhat: $build"

# 1. Stop the app (PostgreSQL keeps running for the backup)
Step "Dung FineDesign"
foreach ($s in @("FineDesign-Web", "FineDesign-Server")) { Stop-ServiceSafe $s }

# 2. Backups
Step "Sao luu database va code hien tai vao $backupDir"
New-Item -ItemType Directory -Force -Path (Join-Path $backupDir "code\server\node_modules"), (Join-Path $backupDir "code\web") | Out-Null
$envMap = Read-EnvMap $EnvFile
if ((Get-Service -Name "FineDesign-PG" -ErrorAction SilentlyContinue).Status -eq "Running") {
  $env:PGPASSWORD = $envMap["PG_PASSWORD"]
  & (Join-Path $PgBin "pg_dump.exe") -h 127.0.0.1 -p $envMap["PG_PORT"] -U $envMap["PG_USER"] -d $envMap["PG_DB"] -F c -f (Join-Path $backupDir "database.dump")
  if ($LASTEXITCODE -ne 0) { throw "pg_dump (sao luu database) that bai, exit $LASTEXITCODE." }
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
} else {
  Write-Host "  FineDesign-PG khong chay: bo qua sao luu database" -ForegroundColor Yellow
}
# Move (same volume: instant) so stale files from the old build cannot linger.
$moves = @(
  @("server\dist", "code\server\dist"),
  @("server\prisma", "code\server\prisma"),
  @("server\node_modules\.prisma", "code\server\node_modules\.prisma"),
  @("web\dist", "code\web\dist"),
  @("web\dist-runtime", "code\web\dist-runtime")
)
foreach ($m in $moves) {
  $src = Join-Path $AppDir $m[0]
  if (Test-Path $src) { Move-Item -Path $src -Destination (Join-Path $backupDir $m[1]) }
}

# 3. New code
Step "Chep code moi vao $AppDir"
& robocopy.exe $NewApp $AppDir /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy that bai (exit $LASTEXITCODE)." }

# 4. Migrations, service configs, start, health check
Step "Chay migration va khoi dong lai FineDesign"
$version = if ($envMap["APP_VERSION"]) { $envMap["APP_VERSION"] } else { "1.0.0" }
Stop-Transcript | Out-Null
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $AppDir "scripts\setup-native.ps1") -AppDir $AppDir -Version $version
$setupExit = $LASTEXITCODE
Start-Transcript -Path (Join-Path $LogDir "update-$stamp.log") -Append | Out-Null
if ($setupExit -ne 0) { throw "Buoc migration/khoi dong that bai. Xem $LogDir\setup-$version.log" }

Write-Host ""
Write-Host "XONG! Da cap nhat FineDesign len ban $build. Mo http://localhost:18080" -ForegroundColor Green
Write-Host "Sao luu truoc cap nhat: $backupDir"
Stop-Transcript | Out-Null
Start-Process "http://localhost:18080"
