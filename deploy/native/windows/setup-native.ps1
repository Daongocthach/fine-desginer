param(
  [Parameter(Mandatory = $true)][string]$AppDir,
  [Parameter(Mandatory = $true)][string]$Version,
  [string]$DataDir = "$env:ProgramData\FineDesign",
  [string]$UpdateManifestUrl = "http://192.168.8.67/fine-design/versions.json",
  # Temp file written by the installer wizard: line 1 = admin username, line 2 = password.
  [string]$AdminFile = ""
)

$ErrorActionPreference = "Stop"

$LogDir = Join-Path $DataDir "logs"
$PgData = Join-Path $DataDir "pgdata"
$UploadsDir = Join-Path $DataDir "uploads"
$StorageDir = Join-Path $DataDir "storage"
$BackupsDir = Join-Path $DataDir "backups"
$RouterData = Join-Path $DataDir "9router"
$EnvFile = Join-Path $DataDir ".env"
$ServicesDir = Join-Path $AppDir "services"

New-Item -ItemType Directory -Force -Path $DataDir, $LogDir, $UploadsDir, $StorageDir, "$StorageDir\releases", "$StorageDir\runtime", "$StorageDir\work", $BackupsDir, $RouterData, $ServicesDir | Out-Null

Start-Transcript -Path (Join-Path $LogDir "setup-$Version.log") -Append | Out-Null

# Any terminating error: log it and exit non-zero so the installer can tell the user.
trap {
  Write-Host "SETUP FAILED: $_"
  Write-Host $_.ScriptStackTrace
  try { Stop-Transcript | Out-Null } catch {}
  if ($AdminFile -and (Test-Path $AdminFile)) { Remove-Item -Force $AdminFile -ErrorAction SilentlyContinue }
  exit 1
}

function Assert-LastExit([string]$What) {
  if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE)." }
}

function Remove-ServiceSafe([string]$Name) {
  if (-not (Get-Service -Name $Name -ErrorAction SilentlyContinue)) { return }
  Stop-ServiceSafe $Name
  & sc.exe delete $Name | Out-Null
  for ($i = 0; $i -lt 20; $i++) {
    if (-not (Get-Service -Name $Name -ErrorAction SilentlyContinue)) { return }
    Start-Sleep -Seconds 1
  }
  throw "Could not remove old service $Name (close services.msc and retry)."
}

function New-RandomHex([int]$Bytes) {
  $buf = New-Object byte[] $Bytes
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buf)
  return -join ($buf | ForEach-Object { $_.ToString("x2") })
}

function New-RandomBase64([int]$Bytes) {
  $buf = New-Object byte[] $Bytes
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buf)
  return [Convert]::ToBase64String($buf)
}

function Read-EnvMap([string]$Path) {
  $map = @{}
  if (-not (Test-Path $Path)) { return $map }
  foreach ($line in Get-Content $Path) {
    $trim = $line.Trim()
    if (-not $trim -or $trim.StartsWith("#")) { continue }
    $idx = $trim.IndexOf("=")
    if ($idx -lt 1) { continue }
    $k = $trim.Substring(0, $idx).Trim()
    $v = $trim.Substring($idx + 1).Trim().Trim('"')
    $map[$k] = $v
  }
  return $map
}

function Set-EnvValue([string]$Path, [string]$Key, [string]$Value) {
  $lines = @()
  if (Test-Path $Path) { $lines = @(Get-Content $Path) }
  $pattern = "^" + [regex]::Escape($Key) + "="
  $found = $false
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match $pattern) {
      $lines[$i] = "$Key=`"$Value`""
      $found = $true
    }
  }
  if (-not $found) { $lines += "$Key=`"$Value`"" }
  Set-Content -Path $Path -Value $lines -Encoding UTF8
}

function Stop-ServiceSafe([string]$Name) {
  $svc = Get-Service -Name $Name -ErrorAction SilentlyContinue
  if ($svc -and $svc.Status -ne "Stopped") {
    Stop-Service -Name $Name -Force -ErrorAction SilentlyContinue
    $svc.WaitForStatus("Stopped", [TimeSpan]::FromSeconds(25))
  }
}

function Install-WinSwService([string]$Id, [string]$DisplayName, [string]$Executable, [string]$Arguments, [string]$WorkDir, [hashtable]$EnvVars, [string[]]$DependsOn = @()) {
  $winswSrc = Join-Path $AppDir "tools\winsw.exe"
  $svcExe = Join-Path $ServicesDir "$Id.exe"
  $svcXml = Join-Path $ServicesDir "$Id.xml"
  Copy-Item -Force $winswSrc $svcExe

  $envXml = ""
  foreach ($k in $EnvVars.Keys) {
    $val = [System.Security.SecurityElement]::Escape([string]$EnvVars[$k])
    $envXml += "  <env name=`"$k`" value=`"$val`" />`n"
  }
  $depXml = ""
  foreach ($d in $DependsOn) {
    $depXml += "  <depend>$d</depend>`n"
  }

  $xml = @"
<service>
  <id>$Id</id>
  <name>$DisplayName</name>
  <description>FineDesign Native Service ($Id)</description>
  <executable>$([System.Security.SecurityElement]::Escape($Executable))</executable>
  <arguments>$([System.Security.SecurityElement]::Escape($Arguments))</arguments>
  <workingdirectory>$([System.Security.SecurityElement]::Escape($WorkDir))</workingdirectory>
$envXml$depXml  <logpath>$([System.Security.SecurityElement]::Escape($LogDir))</logpath>
  <log mode="roll-by-size"><sizeThreshold>10240</sizeThreshold><keepFiles>5</keepFiles></log>
  <onfailure action="restart" delay="5 sec" />
</service>
"@
  Set-Content -Path $svcXml -Value $xml -Encoding UTF8

  $existing = Get-Service -Name $Id -ErrorAction SilentlyContinue
  if (-not $existing) {
    & $svcExe install | Out-Null
  }
}

$NodeExe = Join-Path $AppDir "runtime\node\node.exe"
$PgBin = Join-Path $AppDir "runtime\postgres\bin"
$NginxExe = Join-Path $AppDir "runtime\nginx\nginx.exe"
$PythonExe = Join-Path $AppDir "runtime\python\python.exe"
$ServerDir = Join-Path $AppDir "server"
$WebDist = Join-Path $AppDir "web\dist"
$RuntimeTemplate = Join-Path $AppDir "web\dist-runtime"
$RouterCli = Join-Path $AppDir "runtime\ai-router\node_modules\9router\cli.js"

# 1. Stop web/server/ai-router first (keep PG running if upgrading to take backup)
Stop-ServiceSafe "FineDesign-Web"
Stop-ServiceSafe "FineDesign-Server"
Stop-ServiceSafe "FineDesign-AIRouter"

# 2. Load or initialize .env
$envMap = Read-EnvMap $EnvFile
$pgPort = if ($envMap["PG_PORT"]) { $envMap["PG_PORT"] } else { "5439" }
$pgUser = if ($envMap["PG_USER"]) { $envMap["PG_USER"] } else { "finedesign" }
$pgDb = if ($envMap["PG_DB"]) { $envMap["PG_DB"] } else { "fine_design" }
$pgPass = if ($envMap["PG_PASSWORD"]) { $envMap["PG_PASSWORD"] } else { New-RandomHex 16 }
$jwtSecret = if ($envMap["JWT_SECRET"]) { $envMap["JWT_SECRET"] } else { New-RandomHex 32 }
$encKey = if ($envMap["DATABASE_CONNECTIONS_ENCRYPTION_KEY"]) { $envMap["DATABASE_CONNECTIONS_ENCRYPTION_KEY"] } else { New-RandomBase64 32 }
$httpPort = if ($envMap["HTTP_PORT"]) { $envMap["HTTP_PORT"] } else { "18080" }
$apiPort = if ($envMap["PORT"]) { $envMap["PORT"] } else { "3000" }
$aiPort = if ($envMap["AI_ROUTER_PORT"]) { $envMap["AI_ROUTER_PORT"] } else { "20128" }
$runtimeFirst = if ($envMap["RUNTIME_PORT_FIRST"]) { $envMap["RUNTIME_PORT_FIRST"] } else { "9001" }
$runtimeLast = if ($envMap["RUNTIME_PORT_LAST"]) { $envMap["RUNTIME_PORT_LAST"] } else { "9050" }
$manifestUrl = if ($envMap["UPDATE_MANIFEST_URL"]) { $envMap["UPDATE_MANIFEST_URL"] } else { $UpdateManifestUrl }

$dbUrl = "postgresql://${pgUser}:${pgPass}@127.0.0.1:${pgPort}/${pgDb}"
$cadPython = if (Test-Path $PythonExe) { $PythonExe } else { "" }

# Auto-backup DB before upgrade if PG service is already running
$pgSvc = Get-Service -Name "FineDesign-PG" -ErrorAction SilentlyContinue
if ($pgSvc -and $pgSvc.Status -eq "Running" -and (Test-Path (Join-Path $PgData "PG_VERSION"))) {
  $ts = Get-Date -Format "yyyyMMdd-HHmmss"
  $bkDir = Join-Path $BackupsDir "pre-upgrade-$ts"
  New-Item -ItemType Directory -Force -Path $bkDir | Out-Null
  $env:PGPASSWORD = $pgPass
  & (Join-Path $PgBin "pg_dump.exe") -h 127.0.0.1 -p $pgPort -U $pgUser -d $pgDb -F c -f (Join-Path $bkDir "database.dump")
  if (Test-Path $EnvFile) { Copy-Item $EnvFile (Join-Path $bkDir ".env") }
}

Stop-ServiceSafe "FineDesign-PG"

# Persist .env
$defaults = @{
  NODE_ENV = "production"
  APP_VERSION = $Version
  UPDATE_MANIFEST_URL = $manifestUrl
  PORT = $apiPort
  HTTP_PORT = $httpPort
  PG_PORT = $pgPort
  PG_USER = $pgUser
  PG_DB = $pgDb
  PG_PASSWORD = $pgPass
  DATABASE_URL = $dbUrl
  JWT_SECRET = $jwtSecret
  DATABASE_CONNECTIONS_ENCRYPTION_KEY = $encKey
  COOKIE_SECURE = "auto"
  TRUST_PROXY = "1"
  UPLOAD_DIR = $UploadsDir
  RELEASE_STORAGE_DIR = "$StorageDir\releases"
  RUNTIME_DATA_DIR = "$StorageDir\runtime"
  RELEASE_WORK_DIR = "$StorageDir\work"
  RUNTIME_TEMPLATE_DIR = $RuntimeTemplate
  CAD_CONVERTER_PYTHON = $cadPython
  AI_ROUTER_PORT = $aiPort
  AI_BASE_URL = "http://127.0.0.1:$aiPort/v1"
  RUNTIME_PORT_FIRST = $runtimeFirst
  RUNTIME_PORT_LAST = $runtimeLast
  CHECKPOINT_DISABLE = "1"
  PRISMA_HIDE_UPDATE_MESSAGE = "1"
}
foreach ($k in $defaults.Keys) {
  Set-EnvValue -Path $EnvFile -Key $k -Value $defaults[$k]
}

# 3. Initialize PostgreSQL data directory if fresh install
if (-not (Test-Path (Join-Path $PgData "PG_VERSION"))) {
  New-Item -ItemType Directory -Force -Path $PgData | Out-Null
  $pwFile = Join-Path $env:TEMP "fine-pg-pass.txt"
  Set-Content -Path $pwFile -Value $pgPass -NoNewline -Encoding ASCII
  & (Join-Path $PgBin "initdb.exe") -D $PgData -U $pgUser --pwfile=$pwFile -E UTF8 --locale=C -A scram-sha-256
  Remove-Item -Force $pwFile -ErrorAction SilentlyContinue
  Add-Content -Path (Join-Path $PgData "postgresql.conf") -Value "`nlisten_addresses = '127.0.0.1'`nport = $pgPort`n"
}

# 4. Register & start PostgreSQL service.
# postgres.exe refuses to run as LocalSystem/admin, so it cannot be wrapped by WinSW:
# `pg_ctl register` creates a service whose `pg_ctl runservice` drops admin rights first.
$pgCtl = Join-Path $PgBin "pg_ctl.exe"
$pgSvcInfo = Get-CimInstance Win32_Service -Filter "Name='FineDesign-PG'" -ErrorAction SilentlyContinue
if ($pgSvcInfo -and ($pgSvcInfo.PathName -notmatch 'pg_ctl')) {
  Remove-ServiceSafe "FineDesign-PG"   # left over from an older WinSW-based install
  $pgSvcInfo = $null
}
if (-not $pgSvcInfo) {
  & $pgCtl register -N "FineDesign-PG" -D $PgData -o "-p $pgPort" -S auto -w
  Assert-LastExit "pg_ctl register"
}
Start-Service -Name "FineDesign-PG"

# Wait for PostgreSQL ready
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  & (Join-Path $PgBin "pg_isready.exe") -h 127.0.0.1 -p $pgPort -U $pgUser | Out-Null
  if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 1
}
if (-not $ready) { throw "PostgreSQL did not become ready in time." }

# Ensure database exists
$env:PGPASSWORD = $pgPass
$dbExists = & (Join-Path $PgBin "psql.exe") -h 127.0.0.1 -p $pgPort -U $pgUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$pgDb'"
if ("$dbExists".Trim() -ne "1") {
  & (Join-Path $PgBin "createdb.exe") -h 127.0.0.1 -p $pgPort -U $pgUser $pgDb
  Assert-LastExit "createdb"
}

# 5. Run Prisma migrate deploy & bootstrap initial admin
$envMapFinal = Read-EnvMap $EnvFile
foreach ($k in $envMapFinal.Keys) {
  [Environment]::SetEnvironmentVariable($k, $envMapFinal[$k], "Process")
}
Push-Location $ServerDir
try {
  & $NodeExe ".\node_modules\prisma\build\index.js" migrate deploy
  Assert-LastExit "prisma migrate deploy"
  $bootstrapScript = Join-Path $AppDir "scripts\bootstrap-admin.cjs"
  $adminMarker = Join-Path $DataDir ".admin-created"
  if ((Test-Path $bootstrapScript) -and $AdminFile -and (Test-Path $AdminFile)) {
    $adminLines = @(Get-Content -Path $AdminFile -Encoding UTF8)
    Remove-Item -Force $AdminFile -ErrorAction SilentlyContinue
    $env:FINE_ADMIN_USERNAME = if ($adminLines.Count -gt 0 -and $adminLines[0].Trim()) { $adminLines[0].Trim() } else { "admin" }
    $env:FINE_ADMIN_PASSWORD = if ($adminLines.Count -gt 1) { $adminLines[1] } else { "" }
    # The script lives in scripts\, so point module resolution at the server's node_modules.
    $env:NODE_PATH = Join-Path $ServerDir "node_modules"
    & $NodeExe $bootstrapScript
    $bootstrapExit = $LASTEXITCODE
    Remove-Item Env:FINE_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:NODE_PATH -ErrorAction SilentlyContinue
    if ($bootstrapExit -ne 0) { throw "Creating the admin account failed (exit code $bootstrapExit)." }
    Set-Content -Path $adminMarker -Value (Get-Date -Format o)
  }
} finally {
  Pop-Location
}

# 6. Render nginx.conf
$NginxConf = Join-Path $DataDir "nginx.conf"
& $NodeExe (Join-Path $AppDir "scripts\render-nginx-conf.mjs") `
  --output $NginxConf `
  --web-root $WebDist `
  --data-dir $DataDir `
  --mime-types (Join-Path $AppDir "runtime\nginx\conf\mime.types") `
  --http-port $httpPort `
  --api-port $apiPort `
  --runtime-first $runtimeFirst `
  --runtime-last $runtimeLast

# 7. Register & start 9Router, Server, and Web services
if (Test-Path $RouterCli) {
  Install-WinSwService -Id "FineDesign-AIRouter" -DisplayName "FineDesign AI Router (9Router)" `
    -Executable $NodeExe `
    -Arguments "`"$RouterCli`" -n --skip-update -p $aiPort -H 127.0.0.1 -l" `
    -WorkDir $RouterData `
    -EnvVars @{ USERPROFILE = $RouterData; HOME = $RouterData; DATA_DIR = $RouterData; APPDATA = $DataDir }
  Start-Service -Name "FineDesign-AIRouter"
}

Install-WinSwService -Id "FineDesign-Server" -DisplayName "FineDesign API Server" `
  -Executable $NodeExe `
  -Arguments "dist\main.js" `
  -WorkDir $ServerDir `
  -EnvVars $envMapFinal `
  -DependsOn @("FineDesign-PG")
Start-Service -Name "FineDesign-Server"

Install-WinSwService -Id "FineDesign-Web" -DisplayName "FineDesign Web Gateway (Nginx)" `
  -Executable $NginxExe `
  -Arguments "-c `"$NginxConf`" -g `"daemon off;`"" `
  -WorkDir (Join-Path $AppDir "runtime\nginx") `
  -EnvVars @{} `
  -DependsOn @("FineDesign-Server")
Start-Service -Name "FineDesign-Web"

# 8. Open Windows Firewall for LAN access
New-NetFirewallRule -DisplayName "FineDesign Web ($httpPort)" -Direction Inbound -Protocol TCP -LocalPort $httpPort -Action Allow -ErrorAction SilentlyContinue | Out-Null
New-NetFirewallRule -DisplayName "FineDesign Runtime ($runtimeFirst-$runtimeLast)" -Direction Inbound -Protocol TCP -LocalPort "$runtimeFirst-$runtimeLast" -Action Allow -ErrorAction SilentlyContinue | Out-Null

# 9. Verify health endpoint
$healthy = $false
for ($i = 0; $i -lt 45; $i++) {
  try {
    $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$httpPort/api/health/ready" -UseBasicParsing -TimeoutSec 3
    if ($resp.StatusCode -eq 200) { $healthy = $true; break }
  } catch {}
  Start-Sleep -Seconds 2
}

Stop-Transcript | Out-Null
if (-not $healthy) {
  throw "FineDesign failed health check on http://127.0.0.1:$httpPort/api/health/ready. See $LogDir"
}
