# restore.ps1 - Khoi phuc FINE Designer tu ban sao luu tren Windows
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.

param(
    [Parameter(Position = 0)]
    [string]$BackupDir = "",
    [switch]$Yes
)

. (Join-Path $PSScriptRoot "common.ps1")

Require-Docker

if (-not (Test-Path (Join-Path $FINE_HOME ".env"))) {
    Die "Khong thay ban cai tai $FINE_HOME"
}

if (-not $BackupDir) {
    $BackupDir = Read-Host "Nhap duong dan thu muc backup can khoi phuc"
}
if (-not $BackupDir -or -not (Test-Path -LiteralPath $BackupDir)) {
    Die "Thu muc backup khong ton tai: '$BackupDir'"
}
$BackupDir = (Resolve-Path $BackupDir).Path

$dumpFile = Join-Path $BackupDir "database.dump"
if (-not (Test-Path -LiteralPath $dumpFile)) {
    Die "Backup thieu file database.dump"
}

Test-Package $BackupDir

$versionFile = Join-Path $BackupDir "VERSION"
if (-not (Test-Path -LiteralPath $versionFile)) {
    Die "Backup thieu file VERSION"
}
$BACKUP_VERSION = (Get-Content -LiteralPath $versionFile -TotalCount 1).Trim()
$CURRENT_VERSION = Get-EnvValue "FINE_VERSION"

& cmd.exe /c "docker image inspect fine-designer/server:$BACKUP_VERSION >nul 2>&1"
if ($LASTEXITCODE -ne 0) {
    Die "Chua co image fine-designer/server:$BACKUP_VERSION tren may. Vui long nap image phien ban nay truoc."
}

if (-not $Yes) {
    $backupLeaf = Split-Path $BackupDir -Leaf
    Warn "Toan bo du lieu hien tai (v$CURRENT_VERSION) se bi ghi de boi ban backup $backupLeaf (v$BACKUP_VERSION)."
    $ans = Read-Host "Go RESTORE de tiep tuc"
    if ($ans -ne "RESTORE") {
        Die "Da huy khoi phuc."
    }
}

Log "Dung ung dung..."
Invoke-Dc stop web server

if ($BACKUP_VERSION -ne $CURRENT_VERSION) {
    Log "Chuyen phien ban $CURRENT_VERSION -> $BACKUP_VERSION"
    Set-EnvValue "FINE_VERSION" $BACKUP_VERSION
}

Invoke-Dc up -d postgres
if (-not (Wait-Healthy "postgres" 120)) {
    Die "PostgreSQL khong chay"
}

Log "Khoi phuc database..."
Invoke-Dc exec -T postgres psql -U fine -d postgres -v ON_ERROR_STOP=1 -q `
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'fine_designer' AND pid <> pg_backend_pid();" `
    -c "DROP DATABASE IF EXISTS fine_designer;" `
    -c "CREATE DATABASE fine_designer OWNER fine;"
if ($LASTEXITCODE -ne 0) {
    Die "Khoi tao lai database fine_designer that bai."
}

$pgId = (Invoke-Dc ps -q postgres).Trim()
& docker cp $dumpFile "${pgId}:/tmp/restore_db.dump"
if ($LASTEXITCODE -ne 0) {
    Die "Copy file dump vao container postgres that bai."
}
Invoke-Dc exec -T postgres pg_restore -U fine -d fine_designer --no-owner --exit-on-error /tmp/restore_db.dump
$restoreExit = $LASTEXITCODE
Invoke-Dc exec -T postgres rm -f /tmp/restore_db.dump
if ($restoreExit -ne 0) {
    Die "pg_restore that bai tu database.dump."
}

$image = "fine-designer/server:$BACKUP_VERSION"
foreach ($vol in @("uploads", "storage", "ai_router_data")) {
    $tarPath = Join-Path $BackupDir "$vol.tar.gz"
    if (Test-Path -LiteralPath $tarPath) {
        Log "Khoi phuc volume $vol..."
        $fullVol = "${COMPOSE_PROJECT}_${vol}"
        & docker run --rm --network none --entrypoint= --user 0:0 `
            -v "${fullVol}:/data" -v "${BackupDir}:/backup:ro" `
            $image sh -eu -c "find /data -mindepth 1 -delete && tar -xzf /backup/$vol.tar.gz -C /data && chown -R 1000:1000 /data"
        if ($LASTEXITCODE -ne 0) {
            Die "Khoi phuc volume $vol that bai."
        }
    }
}

Log "Khoi dong lai ung dung..."
Invoke-Dc up -d
if (-not (Wait-Healthy "server" 240)) {
    Die "Server khong healthy sau khi khoi phuc."
}
if (-not (Wait-Healthy "web" 60)) {
    Die "Web khong healthy sau khi khoi phuc."
}

Log "Da khoi phuc thanh cong tu $(Split-Path $BackupDir -Leaf)."
