# uninstall.ps1 - Go cai dat FINE Designer tren Windows (Docker Desktop).
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.
#
# Xoa: container, volume (database, uploads, storage), image fine-designer, chung chi CA da cai,
# shortcut Desktop va thu muc cai dat (FINE_HOME). Mac dinh sao luu truoc ra Desktop.
# Docker Desktop chi bi go khi nguoi dung dong y o cau hoi cuoi.

param([switch]$Yes)

. (Join-Path $PSScriptRoot "common.ps1")

$desktop = [Environment]::GetFolderPath('Desktop')
$hasInstall = Test-Path -LiteralPath (Join-Path $FINE_HOME ".env")
$hasDocker = [bool](Get-Command docker -ErrorAction SilentlyContinue)

Write-Host ""
Warn "Se GO CAI DAT FINE Designer tai $FINE_HOME"
Warn "Toan bo du lieu (du an, tai khoan, database, file upload, release) se bi XOA."
if (-not $Yes) {
    $ans = Read-Host "Go XOA de tiep tuc"
    if ($ans -ne "XOA") { Die "Da huy." }
}

if ($hasDocker) { Require-Docker }

# 1. Sao luu truoc khi xoa (ra Desktop, ngoai thu muc se bi xoa)
if ($hasInstall -and $hasDocker) {
    $keep = "y"
    if (-not $Yes) { $keep = Read-Host "Sao luu du lieu ra Desktop truoc khi xoa? [Y/n]" }
    if ($keep -eq "" -or $keep -match "^[yY]") {
        $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
        $saveDir = Join-Path $desktop "FINE-sao-luu-$stamp"
        New-Item -ItemType Directory -Path $saveDir -Force | Out-Null
        Log "Sao luu -> $saveDir"
        & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "backup.ps1") -DestDir $saveDir
        if ($LASTEXITCODE -ne 0) {
            Die "Sao luu that bai - DUNG go cai dat (chua xoa gi). Chay lai va chon 'n' neu muon xoa khong can sao luu."
        }
        $oldBackups = Join-Path $FINE_HOME "backups"
        if (Test-Path -LiteralPath $oldBackups) {
            $items = Get-ChildItem -LiteralPath $oldBackups -ErrorAction SilentlyContinue
            if ($items) {
                Log "Chuyen cac ban sao luu cu sang $saveDir\backups-cu"
                Move-Item -LiteralPath $oldBackups -Destination (Join-Path $saveDir "backups-cu")
            }
        }
    }
}

# 2. Container, network, volume
if ($hasDocker -and (Test-Path -LiteralPath (Join-Path $FINE_HOME "docker-compose.yml"))) {
    Log "Xoa container va volume du lieu..."
    Invoke-Dc down -v --remove-orphans
    if ($LASTEXITCODE -ne 0) { Warn "docker compose down bao loi - tiep tuc xoa phan con lai." }
}
if ($hasDocker) {
    foreach ($v in @("postgres_data", "uploads", "storage", "opcua_pki")) {
        & cmd.exe /c "docker volume rm ${COMPOSE_PROJECT}_$v >nul 2>&1"
    }
}

# 3. Image cua FINE Designer (postgres:17-alpine chi xoa neu khong con container nao dung)
if ($hasDocker) {
    Log "Xoa Docker images cua FINE Designer..."
    $images = & docker images --format "{{.Repository}}:{{.Tag}}" |
        Where-Object { $_ -like "fine-designer/*" }
    foreach ($img in $images) { & cmd.exe /c "docker image rm $img >nul 2>&1" }
    & cmd.exe /c "docker image rm postgres:17-alpine >nul 2>&1"
}

# 4. Chung chi CA da cai luc cai dat
$caCrt = Join-Path $FINE_HOME "certs\ca.crt"
$thumb = $null
if (Test-Path -LiteralPath $caCrt) {
    try {
        $thumb = (New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($caCrt)).Thumbprint
    } catch {}
}
$certs = Get-ChildItem Cert:\CurrentUser\Root -ErrorAction SilentlyContinue |
    Where-Object { ($thumb -and $_.Thumbprint -eq $thumb) -or $_.Subject -like "CN=FINE Designer CA*" }
foreach ($c in $certs) {
    Log "Go chung chi CA: $($c.Subject) (Windows co the hoi xac nhan)"
    try { Remove-Item -LiteralPath $c.PSPath -Force } catch { Warn "Khong go duoc chung chi: $_" }
}

# 5. Shortcut Desktop
foreach ($s in @("FINE Designer.url")) {
    $p = Join-Path $desktop $s
    if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force }
}

# 6. Docker Desktop (tuy chon)
if ($hasDocker -and -not $Yes) {
    $dd = Read-Host "Go luon Docker Desktop? (chi chon y neu khong dung Docker cho viec khac) [y/N]"
    if ($dd -match "^[yY]$") {
        Log "Go Docker Desktop qua winget..."
        & winget uninstall -e --id Docker.DockerDesktop
    }
}

# 7. Thu muc cai dat: xoa sau khi script va file .bat da thoat (file dang chay bi khoa)
Set-Location $env:TEMP
Log "Da go FINE Designer."
if (Test-Path -LiteralPath $FINE_HOME) {
    Write-Host "Thu muc $FINE_HOME se duoc xoa sau khi dong cua so nay."
    Read-Host "Bam Enter de dong" | Out-Null
    $cmd = "/c timeout /t 3 /nobreak >nul & rmdir /s /q `"$FINE_HOME`""
    Start-Process -FilePath "cmd.exe" -ArgumentList $cmd -WindowStyle Hidden -WorkingDirectory $env:TEMP
} else {
    Read-Host "Bam Enter de dong" | Out-Null
}
exit 0
