<#
.SYNOPSIS
  Builds a self-contained Windows 1-click installer:
  deploy/native/out/FineDesign-v<Version>-win-x64.exe
  Includes: Node 22, PostgreSQL 17, Nginx, 9Router, Python 3.12 + cascadio, WinSW.

.EXAMPLE
  .\deploy\native\windows\build-windows.ps1 -Version 1.5.0
#>
param(
  [Parameter(Mandatory = $true)][string]$Version,
  [string]$NodeVersion = "22.14.0",
  [string]$PgVersion = "17.4-1",
  [string]$NginxVersion = "1.27.4",
  [string]$PythonVersion = "3.12.9",
  [string]$WinSwVersion = "2.12.0",
  [string]$NineRouterVersion = "0.5.123"
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..")).Path
$NativeRoot = Join-Path $RepoRoot "deploy\native"
$CacheDir = Join-Path $NativeRoot "cache\win-x64"
$OutDir = Join-Path $NativeRoot "out"
$StageDir = Join-Path $OutDir "stage-win-x64"

New-Item -ItemType Directory -Force -Path $CacheDir, $OutDir | Out-Null
if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
New-Item -ItemType Directory -Force -Path "$StageDir\runtime", "$StageDir\server", "$StageDir\web", "$StageDir\scripts", "$StageDir\tools" | Out-Null

function Get-CachedFile([string]$Url, [string]$FileName) {
  $dest = Join-Path $CacheDir $FileName
  if (-not (Test-Path $dest)) {
    Write-Host "Downloading $Url ..."
    Invoke-WebRequest -Uri $Url -OutFile $dest -UseBasicParsing
  }
  return $dest
}

# 1. Download & stage portable Node.js 22
$nodeZip = Get-CachedFile "https://nodejs.org/dist/v$NodeVersion/node-v$NodeVersion-win-x64.zip" "node-v$NodeVersion-win-x64.zip"
Expand-Archive -Path $nodeZip -DestinationPath "$StageDir\runtime" -Force
Move-Item "$StageDir\runtime\node-v$NodeVersion-win-x64" "$StageDir\runtime\node"

# 2. Download & stage portable PostgreSQL 17 (trimmed)
$pgZip = Get-CachedFile "https://get.enterprisedb.com/postgresql/postgresql-$PgVersion-windows-x64-binaries.zip" "pg-$PgVersion-win-x64.zip"
$pgTmp = Join-Path $CacheDir "pg-extract"
if (Test-Path $pgTmp) { Remove-Item -Recurse -Force $pgTmp }
Expand-Archive -Path $pgZip -DestinationPath $pgTmp -Force
Move-Item "$pgTmp\pgsql" "$StageDir\runtime\postgres"
foreach ($trim in @("pgAdmin 4", "doc", "include", "StackBuilder", "symbols")) {
  $p = Join-Path "$StageDir\runtime\postgres" $trim
  if (Test-Path $p) { Remove-Item -Recurse -Force $p }
}

# 3. Download & stage portable Nginx
$nginxZip = Get-CachedFile "https://nginx.org/download/nginx-$NginxVersion.zip" "nginx-$NginxVersion.zip"
Expand-Archive -Path $nginxZip -DestinationPath "$StageDir\runtime" -Force
Move-Item "$StageDir\runtime\nginx-$NginxVersion" "$StageDir\runtime\nginx"

# 4. Download WinSW
$winswExe = Get-CachedFile "https://github.com/winsw/winsw/releases/download/v$WinSwVersion/WinSW-x64.exe" "WinSW-$WinSwVersion-x64.exe"
Copy-Item $winswExe "$StageDir\tools\winsw.exe"

# 5. Stage Python 3.12 embeddable + cascadio (for large STEP/IGES CAD files)
$pyZip = Get-CachedFile "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip" "python-$PythonVersion-embed-amd64.zip"
Expand-Archive -Path $pyZip -DestinationPath "$StageDir\runtime\python" -Force
$pthFile = Get-ChildItem "$StageDir\runtime\python\python*._pth" | Select-Object -First 1
if ($pthFile) {
  (Get-Content $pthFile.FullName) -replace "#import site", "import site" | Set-Content $pthFile.FullName
}
$getPip = Get-CachedFile "https://bootstrap.pypa.io/get-pip.py" "get-pip.py"
& "$StageDir\runtime\python\python.exe" $getPip --no-warn-script-location
& "$StageDir\runtime\python\python.exe" -m pip install --no-cache-dir -r "$RepoRoot\designer-server\scripts\cad-converter-requirements.txt"
& "$StageDir\runtime\python\python.exe" -c "import cascadio"

# 6. Install 9Router into portable runtime\ai-router
New-Item -ItemType Directory -Force -Path "$StageDir\runtime\ai-router" | Out-Null
& "$StageDir\runtime\node\npm.cmd" install --prefix "$StageDir\runtime\ai-router" "9router@$NineRouterVersion" --no-audit --no-fund

# 7. Build designer-web (SPA + runtime template)
Push-Location (Join-Path $RepoRoot "designer-web")
try {
  $env:VITE_API_URL = "/api"
  npm ci --no-audit --no-fund
  npm run build
  # `npm run build` also builds the runtime template (dist-runtime).
  Copy-Item -Recurse -Force "dist" "$StageDir\web\dist"
  Copy-Item -Recurse -Force "dist-runtime" "$StageDir\web\dist-runtime"
} finally {
  Pop-Location
}

# 8. Build designer-server (NestJS + Prisma + native win32-x64 node_modules)
Push-Location (Join-Path $RepoRoot "designer-server")
try {
  pnpm install --frozen-lockfile
  pnpm prisma:generate
  pnpm build
  Copy-Item -Recurse -Force "dist" "$StageDir\server\dist"
  Copy-Item -Recurse -Force "prisma" "$StageDir\server\prisma"
  Copy-Item -Recurse -Force "node_modules" "$StageDir\server\node_modules"
  Copy-Item -Force "package.json" "$StageDir\server\package.json"
  New-Item -ItemType Directory -Force -Path "$StageDir\server\scripts" | Out-Null
  Copy-Item -Force "scripts\cad-to-glb.py" "$StageDir\server\scripts\cad-to-glb.py"
  # Fingerprint of the server dependencies (same as build-update.sh: SHA-256 of the lock file without CRs).
  $lock = [IO.File]::ReadAllText((Resolve-Path "pnpm-lock.yaml")).Replace("`r", "")
  $sha = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($lock))
  [IO.File]::WriteAllText("$StageDir\server\.deps-hash", (-join ($sha | ForEach-Object { $_.ToString("x2") })))
} finally {
  Pop-Location
}

# 9. Copy native setup scripts
Copy-Item -Force "$NativeRoot\windows\setup-native.ps1" "$StageDir\scripts\setup-native.ps1"
Copy-Item -Force "$NativeRoot\windows\uninstall-native.ps1" "$StageDir\scripts\uninstall-native.ps1"
Copy-Item -Force "$NativeRoot\windows\pre-upgrade.ps1" "$StageDir\scripts\pre-upgrade.ps1"
Copy-Item -Force "$NativeRoot\common\render-nginx-conf.mjs" "$StageDir\scripts\render-nginx-conf.mjs"
Copy-Item -Force "$RepoRoot\deploy\site\server\bootstrap-admin.cjs" "$StageDir\scripts\bootstrap-admin.cjs"

# 10. Compile single 1-click .exe with Inno Setup
$iscc = @(
  "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
  "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $iscc) {
  throw "Inno Setup 6 (ISCC.exe) not found. Install via: winget install JRSoftware.InnoSetup"
}

& $iscc "/DAppVersion=$Version" "/DStageDir=$StageDir" "/DOutputDir=$OutDir" "$NativeRoot\windows\installer.iss"
Write-Host "Built: $OutDir\FineDesign-v$Version-win-x64.exe"
