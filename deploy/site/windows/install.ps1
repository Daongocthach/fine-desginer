# install.ps1 - Cai dat FINE Designer tren Windows bang Docker Desktop
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.

$PACKAGE_DIR = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
. (Join-Path $PSScriptRoot "common.ps1")

# 1. Kiem tra Docker
$dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
if (-not $dockerCmd) {
    Warn "Khong tim thay Docker tren he thong."
    $choice = Read-Host "Ban co muon cai dat Docker Desktop bang winget ngay bay gio? [Y/n]"
    if ($choice -eq "" -or $choice -match "^[yY]") {
        Log "Dang cai dat Docker Desktop qua winget..."
        & winget install -e --id Docker.DockerDesktop --accept-package-agreements --accept-source-agreements
        Write-Host ""
        Log "========================================================================"
        Log "Da chay xong lenh cai dat Docker Desktop."
        Log "Vui long thuc hien cac buoc sau:"
        Log " 1. Khoi dong lai may tinh neu Windows/winget yeu cau."
        Log " 2. Mo Docker Desktop tu Start menu mot lan (va chap nhan cac dieu khoan)."
        Log " 3. Cho Docker Desktop hien thi trang thai 'Engine running'."
        Log " 4. Bam dup vao CAI-DAT.bat de tiep tuc cai dat FINE Designer."
        Log "========================================================================"
        exit 0
    } else {
        Die "Vui long cai dat Docker Desktop truoc khi chay FINE Designer."
    }
}

Require-Docker

$installMarker = Join-Path $FINE_HOME ".install-complete"
if (Test-Path (Join-Path $FINE_HOME ".env")) {
    if (Test-Path -LiteralPath $installMarker) {
        Die "Da co ban cai tai $FINE_HOME. Dung NANG-CAP.bat de nang cap."
    }
    Warn "Lan cai truoc tai $FINE_HOME chua hoan tat."
    $again = Read-Host "Xoa phan cai do dang (container + du lieu cua lan cai do) va cai lai? [y/N]"
    if ($again -notmatch "^[yY]$") { Die "Da huy." }
    Invoke-Dc down -v --remove-orphans
    Remove-Item -LiteralPath (Join-Path $FINE_HOME ".env") -Force
}

Test-Package $PACKAGE_DIR

$versionFile = Join-Path $PACKAGE_DIR "VERSION"
if (-not (Test-Path -LiteralPath $versionFile)) {
    Die "Chay script tu thu muc goi cai (thieu file VERSION)."
}
$VERSION = (Get-Content -LiteralPath $versionFile -TotalCount 1).Trim()

Log "Cai FINE Designer $VERSION vao $FINE_HOME"

# 2. Tao cac thu muc can thiet
$scriptsDir = Join-Path $FINE_HOME "scripts"
$certsDir   = Join-Path $FINE_HOME "certs"
$backupsDir = Join-Path $FINE_HOME "backups"
$windowsDir = Join-Path $FINE_HOME "windows"
$winBatDir  = Join-Path $windowsDir "bat"

foreach ($d in @($FINE_HOME, $scriptsDir, $certsDir, $backupsDir, $windowsDir, $winBatDir)) {
    if (-not (Test-Path -LiteralPath $d)) {
        New-Item -ItemType Directory -Path $d -Force | Out-Null
    }
}

# 3. Sao chep tep vao FINE_HOME
Copy-Item (Join-Path $PACKAGE_DIR "docker-compose.yml") $FINE_HOME -Force
Copy-Item (Join-Path $PACKAGE_DIR ".env.example") $FINE_HOME -Force
Copy-Item (Join-Path $PACKAGE_DIR "VERSION") $FINE_HOME -Force

$pkgScripts = Join-Path $PACKAGE_DIR "scripts"
if (Test-Path -LiteralPath $pkgScripts) {
    Copy-Item "$pkgScripts\*" $scriptsDir -Force
}

$pkgWindows = Join-Path $PACKAGE_DIR "windows"
if (Test-Path -LiteralPath $pkgWindows) {
    Get-ChildItem -LiteralPath $pkgWindows -Filter "*.ps1" | ForEach-Object {
        Copy-Item $_.FullName $windowsDir -Force
    }
}

$pkgBat = Join-Path $PACKAGE_DIR "windows\bat"
if (Test-Path -LiteralPath $pkgBat) {
    Copy-Item "$pkgBat\*" $winBatDir -Force
    # Sao chep cac file bat van hanh ra goc FINE_HOME
    foreach ($b in @("MO-FINE-DESIGNER.bat", "SAO-LUU.bat", "KHOI-PHUC.bat", "GO-CAI-DAT.bat", "CAP-NHAT.bat")) {
        $srcBat = Join-Path $pkgBat $b
        if (Test-Path -LiteralPath $srcBat) {
            Copy-Item $srcBat $FINE_HOME -Force
        }
    }
}

$pkgDocs = Join-Path $PACKAGE_DIR "docs"
if (Test-Path -LiteralPath $pkgDocs) {
    Copy-Item $pkgDocs $FINE_HOME -Recurse -Force
}

# 4. Nap images
Import-Images $PACKAGE_DIR

# 5. Khoi tao .env
$envFile = Join-Path $FINE_HOME ".env"
Copy-Item (Join-Path $FINE_HOME ".env.example") $envFile -Force
Set-EnvValue "FINE_VERSION" $VERSION
$defaultReg = [Environment]::GetEnvironmentVariable("FINE_REGISTRY")
if (-not $defaultReg) { $defaultReg = "ghcr.io/daongocthach" }
Set-EnvValue "FINE_REGISTRY" $defaultReg
# Tro ly AI: chay 9router trong container ai-router
Enable-AiRouter

# Tu dong tim cac dia chi IP LAN
$ipList = New-Object System.Collections.Generic.List[string]
$ipList.Add("localhost")
if ($env:COMPUTERNAME) {
    $ipList.Add($env:COMPUTERNAME)
}
try {
    $netIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object {
            $_.IPAddress -notlike "127.*" -and
            $_.IPAddress -notlike "169.254.*" -and
            $_.IPAddress -notmatch "^172\.(1[6-9]|2[0-9]|3[0-1])\."
        }
    foreach ($nip in $netIps) {
        if ($nip.IPAddress -and -not $ipList.Contains($nip.IPAddress)) {
            $ipList.Add($nip.IPAddress)
        }
    }
} catch {}
$defaultSiteAddresses = $ipList -join ","

# Kiem tra xung dot cong 80 va 443
$port80Busy = $false
$port443Busy = $false
try {
    $conns = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue
    if ($conns | Where-Object { $_.LocalPort -eq 80 }) { $port80Busy = $true }
    if ($conns | Where-Object { $_.LocalPort -eq 443 }) { $port443Busy = $true }
} catch {}

if ($port80Busy) {
    Warn "Cong 80 dang bi chiem boi tien trinh khac tren Windows. De xuat su dung HTTP_PORT=8080."
    Set-EnvValue "HTTP_PORT" "8080"
}
if ($port443Busy) {
    Warn "Cong 443 dang bi chiem boi tien trinh khac tren Windows. De xuat su dung HTTPS_PORT=8443."
    Set-EnvValue "HTTPS_PORT" "8443"
}
# Dai cong Runtime rieng tung project: tu doi dai neu bi chiem (chua project nao duoc gan cong).
Resolve-RuntimePortRange -Relocate

# Ham hoi cau hinh
function Ask-Config {
    param([string]$Key, [string]$Question, [string]$DefaultValue = "")
    $envVal = [Environment]::GetEnvironmentVariable($Key)
    if ($envVal) {
        Set-EnvValue $Key $envVal
        return
    }
    # Gia tri tu dong phat hien (vd IP LAN) uu tien hon gia tri mau trong .env.example (10.10.1.20...)
    $current = $DefaultValue
    if (-not $current) { $current = Get-EnvValue $Key }
    $ans = Read-Host "$Question [$current]"
    if (-not $ans) { $ans = $current }
    Set-EnvValue $Key $ans
}

Ask-Config "SITE_ADDRESSES" "IP/ten may nguoi dung truy cap, cach nhau dau phay" $defaultSiteAddresses
# Khong hoi: mac dinh cho phep moi PLC (*). Gioi han sau trong .env neu can,
# hoac dat san bien moi truong SITE_NAME / MODBUS_ALLOWED_HOSTS / OPC_UA_ALLOWED_HOSTS truoc khi cai.
foreach ($pair in @(@("SITE_NAME", "may-windows"), @("MODBUS_ALLOWED_HOSTS", "*"), @("OPC_UA_ALLOWED_HOSTS", "*"))) {
    $fromEnv = [Environment]::GetEnvironmentVariable($pair[0])
    if ($fromEnv) { Set-EnvValue $pair[0] $fromEnv } else { Set-EnvValue $pair[0] $pair[1] }
}
Set-EnvValue "CORS_ORIGINS" (Get-CorsOrigins)

# 6. Sinh secrets
Log "Sinh secrets rieng cho site..."
$image = "fine-designer/server:$VERSION"
$pgPass = (& docker run --rm --network none --entrypoint= $image openssl rand -hex 24).Trim()
Set-EnvValue "POSTGRES_PASSWORD" $pgPass

$importSecrets = Join-Path $PACKAGE_DIR "import\secrets.env"
$usedImportSecrets = $false
if (Test-Path -LiteralPath $importSecrets) {
    $impJwt = Get-EnvValue "JWT_SECRET" $importSecrets
    $impEnc = Get-EnvValue "DATABASE_CONNECTIONS_ENCRYPTION_KEY" $importSecrets
    if ($impJwt) {
        Set-EnvValue "JWT_SECRET" $impJwt
        $usedImportSecrets = $true
    }
    if ($impEnc) {
        Set-EnvValue "DATABASE_CONNECTIONS_ENCRYPTION_KEY" $impEnc
        $usedImportSecrets = $true
    }
}
Import-AiSecrets $importSecrets
if (-not (Get-EnvValue "JWT_SECRET")) {
    $jwtSec = (& docker run --rm --network none --entrypoint= $image openssl rand -hex 48).Trim()
    Set-EnvValue "JWT_SECRET" $jwtSec
}
if (-not (Get-EnvValue "DATABASE_CONNECTIONS_ENCRYPTION_KEY")) {
    $encKey = (& docker run --rm --network none --entrypoint= $image openssl rand -base64 32).Trim()
    Set-EnvValue "DATABASE_CONNECTIONS_ENCRYPTION_KEY" $encKey
}
if ($usedImportSecrets) {
    Log "Da ap dung JWT_SECRET va DATABASE_CONNECTIONS_ENCRYPTION_KEY tu import\secrets.env"
}

New-SiteCerts

# 7. Khoi dong PostgreSQL
Log "Khoi dong database..."
Invoke-Dc up -d postgres
if (-not (Wait-Healthy "postgres" 120)) {
    Die "PostgreSQL khong len. Xem: docker compose logs postgres"
}

# 8. Kiem tra import hoac tao admin moi
$importDbDump = Join-Path $PACKAGE_DIR "import\database.dump"
$hasImport = Test-Path -LiteralPath $importDbDump
if ($hasImport) {
    Log "Phat hien du lieu import trong goi cai. Dang khoi phuc du lieu dev..."
    $importDir = Join-Path $PACKAGE_DIR "import"
    if (Test-Path -LiteralPath (Join-Path $importDir "SHA256SUMS")) {
        Test-Package $importDir
    }

    Log "Khoi phuc database tu import\database.dump..."
    $pgId = (Invoke-Dc ps -q postgres).Trim()
    & docker cp $importDbDump "${pgId}:/tmp/db.dump"
    if ($LASTEXITCODE -ne 0) {
        Die "Copy file dump vao container postgres that bai."
    }
    Invoke-Dc exec -T postgres pg_restore -U fine -d fine_designer --no-owner --exit-on-error /tmp/db.dump
    $restoreExit = $LASTEXITCODE
    Invoke-Dc exec -T postgres rm -f /tmp/db.dump
    if ($restoreExit -ne 0) {
        Die "pg_restore that bai tu import\database.dump."
    }

    foreach ($vol in @("uploads", "storage")) {
        $tarPath = Join-Path $importDir "$vol.tar.gz"
        if (Test-Path -LiteralPath $tarPath) {
            Log "Khoi phuc volume $vol..."
            $fullVol = "${COMPOSE_PROJECT}_${vol}"
            & docker run --rm --network none --entrypoint= --user 0:0 `
                -v "${fullVol}:/data" -v "${importDir}:/import:ro" `
                $image sh -eu -c "find /data -mindepth 1 -delete && tar -xzf /import/$vol.tar.gz -C /data && chown -R 1000:1000 /data"
            if ($LASTEXITCODE -ne 0) {
                Die "Khoi phuc volume $vol that bai."
            }
        }
    }
    Log "Da nap xong du lieu dev. Bo qua buoc tao admin vi da co tai khoan trong database."
} else {
    $adminUser = $env:FINE_ADMIN_USERNAME
    if (-not $adminUser) { $adminUser = "admin" }
    $adminPass = $env:FINE_ADMIN_PASSWORD
    if (-not $adminPass) {
        while ($true) {
            Write-Host -NoNewline "Mat khau cho tai khoan quan tri '$adminUser' (10-72 ky tu): "
            $secPass1 = Read-Host -AsSecureString
            Write-Host -NoNewline "Nhap lai mat khau: "
            $secPass2 = Read-Host -AsSecureString
            $bstr1 = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPass1)
            $str1 = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr1)
            [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr1)
            $bstr2 = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPass2)
            $str2 = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr2)
            [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr2)
            if ($str1 -eq $str2 -and $str1.Length -ge 10 -and $str1.Length -le 72) {
                $adminPass = $str1
                break
            }
            Warn "Mat khau khong khop hoac khong du dai (10-72 ky tu). Vui long nhap lai."
        }
    }
    Log "Chay migration va tao tai khoan quan tri..."
    $env:FINE_ADMIN_USERNAME = $adminUser
    $env:FINE_ADMIN_PASSWORD = $adminPass
    Invoke-Dc run --rm --no-deps -e FINE_ADMIN_USERNAME -e FINE_ADMIN_PASSWORD server node site/bootstrap-admin.cjs
    $bootExit = $LASTEXITCODE
    $env:FINE_ADMIN_PASSWORD = ""
    if ($bootExit -ne 0) {
        Die "Khoi tao tai khoan quan tri that bai."
    }
}

# 8b. Cau hinh 9router (tai khoan provider) mang tu Mac
$import9r = Join-Path $PACKAGE_DIR "import\9router.tar.gz"
if (Test-Path -LiteralPath $import9r) {
    Log "Khoi phuc cau hinh 9router (Tro ly AI)..."
    if (-not (Restore-VolumeFromTar "${COMPOSE_PROJECT}_ai_router_data" (Join-Path $PACKAGE_DIR "import") "9router.tar.gz" $image)) {
        Warn "Khoi phuc cau hinh 9router that bai - dang nhap lai provider tai dashboard 9router."
    }
}

# 9. Khoi dong ung dung
Log "Khoi dong ung dung..."
Invoke-Dc up -d
if (-not (Wait-Healthy "server" 240)) {
    Die "Server khong healthy. Xem: docker compose logs server"
}
if (-not (Wait-Healthy "web" 60)) {
    Die "Web (nginx) khong healthy. Xem: docker compose logs web"
}
[System.IO.File]::WriteAllText($installMarker, "$VERSION`n")

# 10. Import chung chi CA
$caCrt = Join-Path $FINE_HOME "certs\ca.crt"
if (Test-Path -LiteralPath $caCrt) {
    Log "Cai dat chung chi CA vao Cert:\CurrentUser\Root..."
    try {
        Import-Certificate -FilePath $caCrt -CertStoreLocation Cert:\CurrentUser\Root | Out-Null
        Log "Da cai chung chi CA vao Trusted Root Certification Authorities."
    } catch {
        Warn "Khong the tu dong import chung chi CA: $_"
    }
}

# 11. Tao shortcut tren Desktop va mo trinh duyet
$corsOrigins = Get-EnvValue "CORS_ORIGINS"
$firstAddress = ($corsOrigins -split ",")[0].Trim()
$desktopPath = [Environment]::GetFolderPath('Desktop')
if ($firstAddress -and (Test-Path -LiteralPath $desktopPath)) {
    $urlFile = Join-Path $desktopPath "FINE Designer.url"
    $shortcutContent = "[InternetShortcut]`r`nURL=$firstAddress`r`n"
    [System.IO.File]::WriteAllText($urlFile, $shortcutContent, [System.Text.Encoding]::ASCII)
    Log "Da tao shortcut Desktop: $urlFile"
}

if ($firstAddress) {
    Start-Process $firstAddress
}

Write-Host ""
Write-Host "========================================================================" -ForegroundColor Green
Write-Host " FINE Designer $VERSION da chay tai $FINE_HOME" -ForegroundColor Green
Write-Host " Truy cap:     $firstAddress" -ForegroundColor Green
if ($hasImport) {
    Write-Host " Dang nhap:    Dung tai khoan co san tu du lieu dev da nhap" -ForegroundColor Green
} else {
    Write-Host " Dang nhap:    $adminUser" -ForegroundColor Green
}
Write-Host " Chung chi CA: $FINE_HOME\certs\ca.crt" -ForegroundColor Green
Write-Host " Tro ly AI:    dashboard 9router http://localhost:$(Get-EnvValue 'AI_ROUTER_PORT') (chi tren may nay)" -ForegroundColor Green
Write-Host ""
Write-Host " LUU Y CHO WINDOWS:" -ForegroundColor Yellow
Write-Host "  - Docker Desktop se tu dong chay lai cac container sau khi khoi dong" -ForegroundColor Yellow
Write-Host "    neu ban bat tinh nang: 'Start Docker Desktop when you sign in'" -ForegroundColor Yellow
Write-Host "    trong Settings (General) cua Docker Desktop." -ForegroundColor Yellow
Write-Host "  - Cac file bat van hanh tai ${FINE_HOME}:" -ForegroundColor Yellow
Write-Host "    * MO-FINE-DESIGNER.bat: Mo trinh duyet va khoi dong neu chua chay" -ForegroundColor Yellow
Write-Host "    * CAP-NHAT.bat:         Cap nhat phien ban moi qua mang (GitHub Registry)" -ForegroundColor Yellow
Write-Host "    * SAO-LUU.bat:          Tao ban sao luu du lieu moi" -ForegroundColor Yellow
Write-Host "    * KHOI-PHUC.bat:        Khoi phuc du lieu tu mot ban sao luu" -ForegroundColor Yellow
Write-Host "    * GO-CAI-DAT.bat:       Go cai dat (hoi sao luu ra Desktop truoc)" -ForegroundColor Yellow
Write-Host "========================================================================" -ForegroundColor Green
