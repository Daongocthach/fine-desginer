<#
.SYNOPSIS
  Imports a FineDesign data package (database, uploads, storage, 9Router, secrets)
  into a native Windows install (FineDesign .exe). Replaces the current data,
  after backing it up to C:\ProgramData\FineDesign\backups\pre-import-<time>.

  Package layout (made by deploy/native/windows/export-data.sh):
    NHAP-DU-LIEU.bat
    scripts\import-data.ps1, scripts\setup-native.ps1
    data\database.dump, database.sql (preferred), uploads.tar.gz, storage.tar.gz, 9router.tar.gz, secrets.env, SHA256SUMS
#>
param(
  [Parameter(Mandatory = $true)][string]$PackageDir,
  [string]$AppDir = "$env:ProgramFiles\FineDesign",
  [string]$DataDir = "$env:ProgramData\FineDesign"
)

$ErrorActionPreference = "Stop"
$DataPath = Join-Path $PackageDir "data"
$LogDir = Join-Path $DataDir "logs"
$EnvFile = Join-Path $DataDir ".env"
$PgBin = Join-Path $AppDir "runtime\postgres\bin"
$TarExe = Join-Path $env:SystemRoot "System32\tar.exe"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
Start-Transcript -Path (Join-Path $LogDir "import-data-$stamp.log") -Append | Out-Null

trap {
  Write-Host ""
  Write-Host "NHAP DU LIEU THAT BAI: $_" -ForegroundColor Red
  Write-Host $_.ScriptStackTrace
  Write-Host "Log: $LogDir\import-data-$stamp.log"
  try { Stop-Transcript | Out-Null } catch {}
  exit 1
}

function Step([string]$Msg) { Write-Host ""; Write-Host "==> $Msg" -ForegroundColor Cyan }
function Assert-LastExit([string]$What) {
  if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)." }
}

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

function Set-EnvValue([string]$Path, [string]$Key, [string]$Value) {
  $lines = @()
  if (Test-Path $Path) { $lines = @(Get-Content $Path) }
  $pattern = "^" + [regex]::Escape($Key) + "="
  $found = $false
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match $pattern) { $lines[$i] = "$Key=`"$Value`""; $found = $true }
  }
  if (-not $found) { $lines += "$Key=`"$Value`"" }
  Set-Content -Path $Path -Value $lines -Encoding UTF8
}

function Stop-ServiceSafe([string]$Name) {
  $svc = Get-Service -Name $Name -ErrorAction SilentlyContinue
  if ($svc -and $svc.Status -ne "Stopped") {
    Stop-Service -Name $Name -Force -ErrorAction SilentlyContinue
    $svc.WaitForStatus("Stopped", [TimeSpan]::FromSeconds(30))
  }
}

function Expand-TarGz([string]$Archive, [string]$Dest) {
  New-Item -ItemType Directory -Force -Path $Dest | Out-Null
  & $TarExe -xzf $Archive -C $Dest
  Assert-LastExit "tar $Archive"
}

# Replaces the contents of $Dest with the archive, keeping the old contents in $BackupTo.
function Restore-Folder([string]$Archive, [string]$Dest, [string]$BackupTo) {
  if (-not (Test-Path $Archive)) { Write-Host "  (khong co $(Split-Path $Archive -Leaf), bo qua)"; return }
  if ((Test-Path $Dest) -and (Get-ChildItem -Force $Dest | Select-Object -First 1)) {
    Move-Item -Path $Dest -Destination $BackupTo
  }
  Expand-TarGz $Archive $Dest
}

# 0. Checks
Step "Kiem tra goi du lieu va ban cai FineDesign"
if (-not (Test-Path (Join-Path $AppDir "runtime\node\node.exe"))) {
  throw "Chua cai FineDesign tai $AppDir. Hay chay file FineDesign-...-win-x64.exe truoc."
}
if (-not (Test-Path $EnvFile)) { throw "Khong thay $EnvFile. Hay cai FineDesign (file .exe) truoc." }
if (-not (Test-Path $TarExe)) { throw "Windows thieu tar.exe (can Windows 10 1803 tro len)." }
$dump = Join-Path $DataPath "database.dump"
if (-not (Test-Path $dump)) { throw "Khong thay $dump." }

$sums = Join-Path $DataPath "SHA256SUMS"
if (Test-Path $sums) {
  foreach ($line in Get-Content $sums) {
    if (-not $line.Trim()) { continue }
    $parts = $line -split "\s+", 2
    $file = Join-Path $DataPath ($parts[1].Trim().TrimStart("*").Replace("./", ""))
    if (-not (Test-Path $file)) { throw "Thieu file trong goi: $file" }
    $hash = (Get-FileHash -Algorithm SHA256 -Path $file).Hash.ToLower()
    if ($hash -ne $parts[0].ToLower()) { throw "File bi hong (sai checksum): $file. Hay chep lai goi du lieu." }
    Write-Host "  OK  $(Split-Path $file -Leaf)"
  }
}

$envMap = Read-EnvMap $EnvFile
$pgPort = $envMap["PG_PORT"]; $pgUser = $envMap["PG_USER"]; $pgDb = $envMap["PG_DB"]
$env:PGPASSWORD = $envMap["PG_PASSWORD"]
$version = if ($envMap["APP_VERSION"]) { $envMap["APP_VERSION"] } else { "1.0.0" }
$backupDir = Join-Path $DataDir "backups\pre-import-$stamp"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

# 1. Stop app services (keep PostgreSQL running for backup/restore)
Step "Dung cac dich vu FineDesign"
foreach ($s in @("FineDesign-Web", "FineDesign-Server", "FineDesign-AIRouter")) { Stop-ServiceSafe $s }
$pg = Get-Service -Name "FineDesign-PG" -ErrorAction SilentlyContinue
if (-not $pg) { throw "Khong co dich vu FineDesign-PG. Hay chay lai file cai FineDesign .exe." }
if ($pg.Status -ne "Running") { Start-Service "FineDesign-PG"; Start-Sleep -Seconds 3 }
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  & (Join-Path $PgBin "pg_isready.exe") -h 127.0.0.1 -p $pgPort -U $pgUser | Out-Null
  if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 1
}
if (-not $ready) { throw "PostgreSQL khong san sang." }

# 2. Backup current data
Step "Sao luu du lieu hien tai vao $backupDir"
& (Join-Path $PgBin "pg_dump.exe") -h 127.0.0.1 -p $pgPort -U $pgUser -d $pgDb -F c -f (Join-Path $backupDir "database.dump")
Assert-LastExit "pg_dump (backup)"
Copy-Item $EnvFile (Join-Path $backupDir ".env")

# 3. Restore database
Step "Nap database (co the mat 1-2 phut)"
& (Join-Path $PgBin "dropdb.exe") -h 127.0.0.1 -p $pgPort -U $pgUser --if-exists --force $pgDb
Assert-LastExit "dropdb"
& (Join-Path $PgBin "createdb.exe") -h 127.0.0.1 -p $pgPort -U $pgUser $pgDb
Assert-LastExit "createdb"
$sql = Join-Path $DataPath "database.sql"
if (Test-Path $sql) {
  # Plain SQL made by export-data.sh, without options the bundled PostgreSQL 17 rejects.
  $env:PGCLIENTENCODING = "UTF8"
  $env:PGOPTIONS = "-c client_min_messages=warning"
  & (Join-Path $PgBin "psql.exe") -h 127.0.0.1 -p $pgPort -U $pgUser -d $pgDb -q -X -v ON_ERROR_STOP=1 -f $sql | Out-Null
  Assert-LastExit "psql (database.sql)"
} else {
  & (Join-Path $PgBin "pg_restore.exe") -h 127.0.0.1 -p $pgPort -U $pgUser -d $pgDb --no-owner --no-acl --exit-on-error $dump
  Assert-LastExit "pg_restore"
}

# 4. Files
Step "Chep uploads"
Restore-Folder (Join-Path $DataPath "uploads.tar.gz") (Join-Path $DataDir "uploads") (Join-Path $backupDir "uploads")
Step "Chep storage (ban phat hanh, runtime)"
Restore-Folder (Join-Path $DataPath "storage.tar.gz") (Join-Path $DataDir "storage") (Join-Path $backupDir "storage")
foreach ($sub in @("releases", "runtime", "work")) {
  New-Item -ItemType Directory -Force -Path (Join-Path $DataDir "storage\$sub") | Out-Null
}
Step "Chep cau hinh 9Router"
Restore-Folder (Join-Path $DataPath "9router.tar.gz") (Join-Path $DataDir "9router") (Join-Path $backupDir "9router")

# 5. Secrets (JWT, DB-connection encryption key, AI key/model)
Step "Cap nhat secrets vao .env"
$secretsFile = Join-Path $DataPath "secrets.env"
if (Test-Path $secretsFile) {
  $secrets = Read-EnvMap $secretsFile
  foreach ($k in $secrets.Keys) {
    if ($secrets[$k]) { Set-EnvValue -Path $EnvFile -Key $k -Value $secrets[$k]; Write-Host "  $k" }
  }
}
# Imported DB already has its own accounts: the installer must not ask for a new admin.
Set-Content -Path (Join-Path $DataDir ".admin-created") -Value "imported $stamp"

# 6. Re-run native setup: rewrites service configs from .env, runs migrations, starts everything
Step "Cau hinh lai dich vu, chay migration va khoi dong FineDesign"
$newSetup = Join-Path $PackageDir "scripts\setup-native.ps1"
if (Test-Path $newSetup) { Copy-Item -Force $newSetup (Join-Path $AppDir "scripts\setup-native.ps1") }
Stop-Transcript | Out-Null
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $AppDir "scripts\setup-native.ps1") -AppDir $AppDir -Version $version
$setupExit = $LASTEXITCODE
Start-Transcript -Path (Join-Path $LogDir "import-data-$stamp.log") -Append | Out-Null
if ($setupExit -ne 0) { throw "Buoc cau hinh/khoi dong that bai. Xem $LogDir\setup-$version.log" }

Write-Host ""
Write-Host "XONG! Da nap toan bo du lieu. Mo http://localhost:18080 va dang nhap bang tai khoan nhu tren may cu." -ForegroundColor Green
Write-Host "Du lieu cu da sao luu tai: $backupDir"
Stop-Transcript | Out-Null
Start-Process "http://localhost:18080"
