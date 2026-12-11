param(
  [Parameter(Mandatory = $true)][string]$AppDir,
  [string]$DataDir = "$env:ProgramData\FineDesign"
)

# Runs from the installer BEFORE files are copied over an existing install: running
# services lock their binaries (nginx.exe, postgres.exe, node.exe), so the copy fails
# with "DeleteFile failed; code 5". Backs up the database while PostgreSQL is still up,
# then stops every FineDesign service and any process still running from $AppDir.

$ErrorActionPreference = "Continue"
$LogDir = Join-Path $DataDir "logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
Start-Transcript -Path (Join-Path $LogDir "pre-upgrade.log") -Append | Out-Null

function Stop-ServiceSafe([string]$Name) {
  $svc = Get-Service -Name $Name -ErrorAction SilentlyContinue
  if ($svc -and $svc.Status -ne "Stopped") {
    Write-Host "Stopping $Name"
    Stop-Service -Name $Name -Force -ErrorAction SilentlyContinue
    try { $svc.WaitForStatus("Stopped", [TimeSpan]::FromSeconds(30)) } catch { Write-Host "  $Name did not stop in time" }
  }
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

foreach ($name in @("FineDesign-Web", "FineDesign-Server", "FineDesign-AIRouter")) { Stop-ServiceSafe $name }

# Back up the database with the old binaries while PostgreSQL still runs.
$pgSvc = Get-Service -Name "FineDesign-PG" -ErrorAction SilentlyContinue
$pgDump = Join-Path $AppDir "runtime\postgres\bin\pg_dump.exe"
$envFile = Join-Path $DataDir ".env"
if ($pgSvc -and $pgSvc.Status -eq "Running" -and (Test-Path $pgDump) -and (Test-Path $envFile)) {
  $envMap = Read-EnvMap $envFile
  $bkDir = Join-Path $DataDir ("backups\pre-upgrade-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
  New-Item -ItemType Directory -Force -Path $bkDir | Out-Null
  $env:PGPASSWORD = $envMap["PG_PASSWORD"]
  & $pgDump -h 127.0.0.1 -p $envMap["PG_PORT"] -U $envMap["PG_USER"] -d $envMap["PG_DB"] -F c -f (Join-Path $bkDir "database.dump")
  if ($LASTEXITCODE -ne 0) { Write-Host "WARNING: pg_dump failed (exit $LASTEXITCODE); continuing without a backup." }
  Copy-Item $envFile (Join-Path $bkDir ".env") -ErrorAction SilentlyContinue
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}
Stop-ServiceSafe "FineDesign-PG"

# Leftovers (nginx workers, orphaned node/postgres) still hold files open.
$prefix = (Join-Path $AppDir "").ToLowerInvariant()
for ($round = 0; $round -lt 3; $round++) {
  $procs = @(Get-CimInstance Win32_Process | Where-Object {
    $_.ExecutablePath -and $_.ExecutablePath.ToLowerInvariant().StartsWith($prefix)
  })
  if ($procs.Count -eq 0) { break }
  foreach ($p in $procs) {
    Write-Host "Killing $($p.Name) (PID $($p.ProcessId)): $($p.ExecutablePath)"
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
  }
  Start-Sleep -Seconds 2
}

$left = @(Get-CimInstance Win32_Process | Where-Object {
  $_.ExecutablePath -and $_.ExecutablePath.ToLowerInvariant().StartsWith($prefix)
})
Stop-Transcript | Out-Null
if ($left.Count -gt 0) { exit 1 }
exit 0
