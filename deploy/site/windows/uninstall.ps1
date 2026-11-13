# uninstall.ps1 - Go cai dat FineDesign tren Windows (Docker Desktop).
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.
#
# Xoa: container, volume (database, uploads, storage), image fine-design, chung chi CA da cai,
# shortcut Desktop va thu muc cai dat (FINE_HOME). Mac dinh sao luu truoc ra Desktop.
# KHONG go Docker Desktop (co the dang dung cho viec khac); muon go thi go tay trong Settings > Apps.

param([switch]$Yes)

. (Join-Path $PSScriptRoot "common.ps1")

$desktop = [Environment]::GetFolderPath('Desktop')
$hasInstall = Test-Path -LiteralPath (Join-Path $FINE_HOME ".env")
$hasDocker = [bool](Get-Command docker -ErrorAction SilentlyContinue)

Write-Host ""
Warn "Se GO CAI DAT FineDesign tai $FINE_HOME"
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
    # compose down co the hong (thieu .env, thu muc cai da bi xoa tu lan go truoc...).
    # Xoa thang moi container/network mang nhan project, khong phu thuoc file compose.
    $label = "label=com.docker.compose.project=$COMPOSE_PROJECT"
    $left = @(& docker ps -aq --filter $label | Where-Object { $_ })
    if ($left.Count -gt 0) {
        Log "Dung va xoa $($left.Count) container FineDesign con lai..."
        & docker rm -f @left | Out-Null
    }
    $nets = @(& docker network ls -q --filter $label | Where-Object { $_ })
    foreach ($n in $nets) { & cmd.exe /c "docker network rm $n >nul 2>&1" }
    foreach ($v in @("postgres_data", "uploads", "storage", "opcua_pki", "ai_router_data")) {
        & cmd.exe /c "docker volume rm ${COMPOSE_PROJECT}_$v >nul 2>&1"
    }
    $still = @(& docker ps -aq --filter $label | Where-Object { $_ })
    if ($still.Count -gt 0) {
        Warn "Van con $($still.Count) container FineDesign. Xem: docker ps -a --filter $label"
    } else {
        Log "Da xoa het container FineDesign."
    }
}

# 3. Image cua FineDesign (postgres:17-alpine chi xoa neu khong con container nao dung)
if ($hasDocker) {
    Log "Xoa Docker images cua FineDesign..."
    $images = & docker images --format "{{.Repository}}:{{.Tag}}" |
        Where-Object { $_ -like "fine-design/*" }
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
    Where-Object { ($thumb -and $_.Thumbprint -eq $thumb) -or $_.Subject -like "CN=FineDesign CA*" }
foreach ($c in $certs) {
    Log "Go chung chi CA: $($c.Subject) (Windows co the hoi xac nhan)"
    try { Remove-Item -LiteralPath $c.PSPath -Force } catch { Warn "Khong go duoc chung chi: $_" }
}

# 5. Shortcut Desktop
foreach ($s in @("FineDesign.url")) {
    $p = Join-Path $desktop $s
    if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force }
}

# 6. Thu muc cai dat: xoa sau khi script va file .bat da thoat (file dang chay bi khoa)
Set-Location $env:TEMP
Log "Da go FineDesign."
# 7. Tat Docker Desktop neu khong con container nao khac dang chay (khong go Docker Desktop).
if ($hasDocker) {
    $others = @(& docker ps -q 2>$null | Where-Object { $_ })
    if ($others.Count -gt 0) {
        Warn "Docker con $($others.Count) container cua phan mem khac dang chay - giu Docker Desktop chay."
    } else {
        Log "Tat Docker Desktop..."
        & cmd.exe /c "docker desktop stop >nul 2>&1"
        if ($LASTEXITCODE -ne 0) {
            # Docker Desktop ban cu chua co lenh 'docker desktop stop'.
            foreach ($p in @("Docker Desktop", "com.docker.backend", "com.docker.build", "com.docker.proxy")) {
                Get-Process -Name $p -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
            }
            & cmd.exe /c "wsl --terminate docker-desktop >nul 2>&1"
        }
        Start-Sleep -Seconds 3
        if (Get-Process -Name "Docker Desktop" -ErrorAction SilentlyContinue) {
            Warn "Chua tat duoc Docker Desktop. Tat tay: chuot phai icon Docker o khay he thong > Quit Docker Desktop."
        } else {
            Log "Da tat Docker Desktop (van con cai tren may; go han trong Settings > Apps neu muon)."
        }
    }
}
if (Test-Path -LiteralPath $FINE_HOME) {
    Write-Host "Thu muc $FINE_HOME se duoc xoa sau khi dong cua so nay."
    Read-Host "Bam Enter de dong" | Out-Null
    $cmd = "/c timeout /t 3 /nobreak >nul & rmdir /s /q `"$FINE_HOME`""
    Start-Process -FilePath "cmd.exe" -ArgumentList $cmd -WindowStyle Hidden -WorkingDirectory $env:TEMP
} else {
    Read-Host "Bam Enter de dong" | Out-Null
}
exit 0
