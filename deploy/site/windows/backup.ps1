# backup.ps1 - Sao luu toan bo du lieu FINE Designer tren Windows
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.

param([string]$DestDir = "")

. (Join-Path $PSScriptRoot "common.ps1")

Require-Docker

$envFile = Join-Path $FINE_HOME ".env"
if (-not (Test-Path -LiteralPath $envFile)) {
    Die "Khong thay ban cai tai $FINE_HOME"
}

$backupRoot = $DestDir
if (-not $backupRoot) {
    $backupRoot = Get-EnvValue "BACKUP_DIR"
}
if (-not $backupRoot) {
    $backupRoot = ".\backups"
}
if (-not [System.IO.Path]::IsPathRooted($backupRoot)) {
    $backupRoot = Join-Path $FINE_HOME $backupRoot.TrimStart('.\')
}

$keepStr = Get-EnvValue "BACKUP_KEEP"
$keep = 14
if ($keepStr -and $keepStr -match "^\d+$") {
    $keep = [int]$keepStr
}

$site = Get-EnvValue "SITE_NAME"
if (-not $site) { $site = "site" }
$version = Get-EnvValue "FINE_VERSION"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$DEST = Join-Path $backupRoot "${site}-${stamp}-v${version}"

if (-not (Test-Path -LiteralPath $DEST)) {
    New-Item -ItemType Directory -Path $DEST -Force | Out-Null
}

Log "Backup -> $DEST"

# 1. Kiem tra postgres
$pgRunning = (Invoke-Dc ps --status running -q postgres).Trim()
if (-not $pgRunning) {
    Invoke-Dc up -d postgres
}
if (-not (Wait-Healthy "postgres" 120)) {
    Die "PostgreSQL khong chay"
}

# 2. Dump database
Log "Dump database..."
Invoke-Dc exec -T postgres pg_dump -U fine -d fine_designer -Fc -f /tmp/backup_db.dump
if ($LASTEXITCODE -ne 0) {
    Die "Lenh pg_dump trong postgres container that bai."
}

$pgId = (Invoke-Dc ps -q postgres).Trim()
$targetDump = Join-Path $DEST "database.dump"
& docker cp "${pgId}:/tmp/backup_db.dump" $targetDump
$cpExit = $LASTEXITCODE
Invoke-Dc exec -T postgres rm -f /tmp/backup_db.dump

if ($cpExit -ne 0 -or -not (Test-Path -LiteralPath $targetDump) -or (Get-Item -LiteralPath $targetDump).Length -eq 0) {
    Die "Dump database that bai hoac file rong."
}

# 3. Nen volume uploads va storage
$image = "fine-designer/server:$version"
$backupVols = @("uploads", "storage")
if (Test-VolumeExists "${COMPOSE_PROJECT}_ai_router_data") { $backupVols += "ai_router_data" }
foreach ($vol in $backupVols) {
    Log "Nen volume $vol..."
    $fullVol = "${COMPOSE_PROJECT}_${vol}"
    & docker run --rm --network none --entrypoint= --user 0:0 `
        -v "${fullVol}:/data:ro" -v "${DEST}:/backup" `
        $image tar -czf "/backup/${vol}.tar.gz" -C /data .
    if ($LASTEXITCODE -ne 0) {
        Die "Nen volume $vol that bai."
    }
}

# 4. Sao chep .env va nen certs
Copy-Item $envFile (Join-Path $DEST "env") -Force

$certsDir = Join-Path $FINE_HOME "certs"
if (Test-Path -LiteralPath $certsDir) {
    & tar.exe -czf (Join-Path $DEST "certs.tar.gz") -C $FINE_HOME certs
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $DEST "VERSION"), "$version`n", $utf8NoBom)

# 5. Tao SHA256SUMS dinh dang sha256sum
$filesToHash = New-Object System.Collections.Generic.List[string]
$filesToHash.Add("database.dump")
$filesToHash.Add("uploads.tar.gz")
$filesToHash.Add("storage.tar.gz")
if (Test-Path -LiteralPath (Join-Path $DEST "ai_router_data.tar.gz")) {
    $filesToHash.Add("ai_router_data.tar.gz")
}
if (Test-Path -LiteralPath (Join-Path $DEST "certs.tar.gz")) {
    $filesToHash.Add("certs.tar.gz")
}
$filesToHash.Add("env")
$filesToHash.Add("VERSION")

$hashLines = New-Object System.Collections.Generic.List[string]
foreach ($f in $filesToHash) {
    $p = Join-Path $DEST $f
    if (Test-Path -LiteralPath $p) {
        $h = (Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash.ToLower()
        $hashLines.Add("$h  $f")
    }
}
$sumsContent = ($hashLines -join "`n") + "`n"
[System.IO.File]::WriteAllText((Join-Path $DEST "SHA256SUMS"), $sumsContent, $utf8NoBom)

# 6. Giu lai KEEP ban moi nhat
try {
    $pattern = "${site}-*"
    $existingDirs = Get-ChildItem -LiteralPath $backupRoot -Directory -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -like $pattern } |
        Sort-Object CreationTime -Descending
    if ($existingDirs -and $existingDirs.Count -gt $keep) {
        $toRemove = $existingDirs | Select-Object -Skip $keep
        foreach ($d in $toRemove) {
            Log "Xoa backup cu: $($d.FullName)"
            Remove-Item -LiteralPath $d.FullName -Recurse -Force
        }
    }
} catch {
    Warn "Khong the don dep backup cu: $_"
}

Log "Hoan tat sao luu: $DEST"
Write-Output $DEST
