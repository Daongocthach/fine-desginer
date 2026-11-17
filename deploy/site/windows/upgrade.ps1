# upgrade.ps1 - Nang cap FineDesign tai site len phien ban moi tren Windows
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.

param(
    [switch]$Yes,
    [string]$PackageDir = "",
    [switch]$NoImages,
    [switch]$ReplaceData
)

. (Join-Path $PSScriptRoot "common.ps1")

if ($PackageDir) {
    if (Test-Path -LiteralPath $PackageDir) {
        $PACKAGE_DIR = (Resolve-Path -LiteralPath $PackageDir).Path
    } else {
        Die "Thu muc goi cai khong ton tai: $PackageDir"
    }
} else {
    $PACKAGE_DIR = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
}

Require-Docker

$versionFile = Join-Path $PACKAGE_DIR "VERSION"
if (-not (Test-Path -LiteralPath $versionFile)) {
    Die "Chay script tu thu muc goi cai moi (thieu file VERSION)."
}
$envFile = Join-Path $FINE_HOME ".env"
if (-not (Test-Path -LiteralPath $envFile)) {
    Die "Chua co ban cai tai $FINE_HOME. Dung CAI-DAT.bat de cai dat."
}

$NEW_VERSION = (Get-Content -LiteralPath $versionFile -TotalCount 1).Trim()
$OLD_VERSION = Get-EnvValue "FINE_VERSION"

Log "Nang cap $OLD_VERSION -> $NEW_VERSION tai $FINE_HOME"

if ($NEW_VERSION -eq $OLD_VERSION) {
    Warn "Phien ban giong ban dang chay; tiep tuc se cai lai."
}

if ($ReplaceData) {
    $importDir = Join-Path $PACKAGE_DIR "import"
    foreach ($required in @("database.dump", "uploads.tar.gz", "storage.tar.gz", "secrets.env", "SHA256SUMS")) {
        if (-not (Test-Path -LiteralPath (Join-Path $importDir $required))) {
            Die "Goi ghi de du lieu thieu import\$required. Hay export va dong goi lai."
        }
    }
    Test-Package $importDir
    foreach ($key in @("JWT_SECRET", "DATABASE_CONNECTIONS_ENCRYPTION_KEY")) {
        if (-not (Get-EnvValue $key (Join-Path $importDir "secrets.env"))) {
            Die "Goi import thieu khoa $key. Chua thay doi du lieu may dich."
        }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $PACKAGE_DIR "windows\import-package-data.ps1"))) {
        Die "Goi thieu windows\import-package-data.ps1."
    }
    Warn "GHI DE toan bo database (project, script, tai khoan, lich su), uploads va storage bang du lieu trong goi."
    if (-not $Yes) {
        $confirm = Read-Host "Go REPLACE de xac nhan (se backup truoc khi ghi de)"
        if ($confirm -cne "REPLACE") { Die "Da huy ghi de du lieu." }
    }
}

if (-not $Yes -and -not $ReplaceData) {
    $ans = Read-Host "He thong se dung vai phut trong luc nang cap. Tiep tuc? [y/N]"
    if ($ans -notmatch "^[yY]$") {
        Die "Da huy nang cap."
    }
}

if (-not $NoImages) {
    Test-Package $PACKAGE_DIR
} else {
    & cmd.exe /c "docker image inspect fine-design/server:${NEW_VERSION} >nul 2>&1"
    if ($LASTEXITCODE -ne 0) {
        Die "Khong tim thay image fine-design/server:${NEW_VERSION} trong Docker."
    }
    & cmd.exe /c "docker image inspect fine-design/web:${NEW_VERSION} >nul 2>&1"
    if ($LASTEXITCODE -ne 0) {
        Die "Khong tim thay image fine-design/web:${NEW_VERSION} trong Docker."
    }
    & cmd.exe /c "docker image inspect fine-design/ai-router:${NEW_VERSION} >nul 2>&1"
    if ($LASTEXITCODE -ne 0) {
        Die "Khong tim thay image fine-design/ai-router:${NEW_VERSION} trong Docker."
    }
}

# 1. Sao luu truoc khi nang cap
# Backup co the phai bat postgres (tao mang Docker) bang script cu da cai: go trung dai mang truoc.
Resolve-DockerSubnet
Log "Backup truoc khi nang cap..."
$backupScript = Join-Path $FINE_HOME "windows\backup.ps1"
if (-not (Test-Path -LiteralPath $backupScript)) {
    $backupScript = Join-Path $PACKAGE_DIR "windows\backup.ps1"
}
$backupOutput = & powershell -NoProfile -ExecutionPolicy Bypass -File $backupScript
if ($LASTEXITCODE -ne 0) {
    Die "Backup that bai, dung nang cap (chua thay doi gi tren he thong)."
}
$backupLines = $backupOutput | Where-Object { $_ -ne $null -and $_.ToString().Trim() -ne "" }
$BACKUP_PATH = ($backupLines[-1]).ToString().Trim()

if (-not (Test-Path -LiteralPath $BACKUP_PATH)) {
    Die "Backup that bai, dung nang cap (chua thay doi gi tren he thong)."
}
Log "Backup: $BACKUP_PATH"

# 2. Thu muc rollback
$ROLLBACK_DIR = Join-Path $FINE_HOME ".rollback-$OLD_VERSION"
if (Test-Path -LiteralPath $ROLLBACK_DIR) {
    Remove-Item -LiteralPath $ROLLBACK_DIR -Recurse -Force
}
New-Item -ItemType Directory -Path $ROLLBACK_DIR -Force | Out-Null
Copy-Item (Join-Path $FINE_HOME "docker-compose.yml") $ROLLBACK_DIR -Force
if (Test-Path (Join-Path $FINE_HOME "windows")) {
    Copy-Item (Join-Path $FINE_HOME "windows") $ROLLBACK_DIR -Recurse -Force
}
Copy-Item (Join-Path $FINE_HOME ".env") (Join-Path $ROLLBACK_DIR "env") -Force

function Rollback-Upgrade {
    Warn "Nang cap gap su co - quay ve $OLD_VERSION va khoi phuc database tu ban backup."
    $failLog = Join-Path $FINE_HOME "upgrade-failed-$NEW_VERSION.log"
    try {
        & cmd.exe /c "docker compose --project-name $COMPOSE_PROJECT --project-directory ""$FINE_HOME"" -f ""$FINE_HOME\docker-compose.yml"" --env-file ""$FINE_HOME\.env"" logs --tail 200 server > ""$failLog"" 2>&1"
    } catch {}
    try {
        Invoke-Dc down | Out-Null
    } catch {}
    Copy-Item (Join-Path $ROLLBACK_DIR "docker-compose.yml") (Join-Path $FINE_HOME "docker-compose.yml") -Force
    if (Test-Path (Join-Path $ROLLBACK_DIR "windows")) {
        Copy-Item (Join-Path $ROLLBACK_DIR "windows") $FINE_HOME -Recurse -Force
    }
    Copy-Item (Join-Path $ROLLBACK_DIR "env") (Join-Path $FINE_HOME ".env") -Force
    $restoreScript = Join-Path $FINE_HOME "windows\restore.ps1"
    & powershell -NoProfile -ExecutionPolicy Bypass -File $restoreScript -BackupDir $BACKUP_PATH -Yes
    Die "Da quay ve $OLD_VERSION. Xem log loi tai: $failLog"
}

# 3. Nap image va cap nhat file
if (-not $NoImages) {
    Import-Images $PACKAGE_DIR
}
Copy-Item (Join-Path $PACKAGE_DIR "docker-compose.yml") $FINE_HOME -Force
Copy-Item (Join-Path $PACKAGE_DIR ".env.example") $FINE_HOME -Force
Copy-Item (Join-Path $PACKAGE_DIR "VERSION") $FINE_HOME -Force

$pkgScripts = Join-Path $PACKAGE_DIR "scripts"
if (Test-Path -LiteralPath $pkgScripts) {
    $targetScripts = Join-Path $FINE_HOME "scripts"
    if (-not (Test-Path -LiteralPath $targetScripts)) {
        New-Item -ItemType Directory -Path $targetScripts -Force | Out-Null
    }
    Copy-Item "$pkgScripts\*" $targetScripts -Force
}

$pkgWindows = Join-Path $PACKAGE_DIR "windows"
if (Test-Path -LiteralPath $pkgWindows) {
    Get-ChildItem -LiteralPath $pkgWindows -Filter "*.ps1" | ForEach-Object {
        Copy-Item $_.FullName (Join-Path $FINE_HOME "windows") -Force
    }
}

$pkgBat = Join-Path $PACKAGE_DIR "windows\bat"
if (Test-Path -LiteralPath $pkgBat) {
    Copy-Item "$pkgBat\*" (Join-Path $FINE_HOME "windows\bat") -Force
    foreach ($b in @("MO-FINE-DESIGN.bat", "SAO-LUU.bat", "KHOI-PHUC.bat", "GO-CAI-DAT.bat", "CAP-NHAT.bat")) {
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

# Dai cong Runtime: phai doc truoc khi nap bien moi tu .env.example (buoc do se ghi mac dinh 9001-9050).
$hadRuntimePorts = [bool](Get-EnvValue "RUNTIME_PORT_FIRST")

# Them cac bien moi tu .env.example
$exampleLines = [System.IO.File]::ReadAllLines((Join-Path $PACKAGE_DIR ".env.example"))
foreach ($el in $exampleLines) {
    if ($el -match "^([A-Z_][A-Z0-9_]*)=(.*)$") {
        $k = $matches[1]
        $existing = Get-EnvValue $k
        if ($existing -eq "") {
            $v = $matches[2].Trim('"', "'")
            Set-EnvValue $k $v
            Log "Them bien moi vao .env: $k"
        }
    }
}
Set-EnvValue "FINE_VERSION" $NEW_VERSION
# Dia chi truy cap theo FINE_TLS hien tai (ban cu chua co FINE_TLS -> HTTP).
Set-EnvValue "CORS_ORIGINS" (Get-CorsOrigins)
if (-not (Test-Path -LiteralPath (Join-Path $FINE_HOME "certs\server.crt"))) { New-SiteCerts | Out-Host }
# Lan dau len ban co cong Runtime: chua project nao gan cong nen duoc doi dai neu bi chiem.
Resolve-RuntimePortRange -Relocate:(-not $hadRuntimePorts)

# Tro ly AI: bat container ai-router neu server van tro vao 127.0.0.1/localhost (khong dung duoc trong Docker).
# Giu nguyen neu nguoi dung da tro AI_BASE_URL sang may khac.
$aiUrl = Get-EnvValue "AI_BASE_URL"
$aiProfiles = @((Get-EnvValue "COMPOSE_PROFILES") -split "," | ForEach-Object { $_.Trim() })
if (($aiProfiles -notcontains "ai") -and ((-not $aiUrl) -or ($aiUrl -match "(127\.0\.0\.1|localhost):20128"))) {
    Log "Bat Tro ly AI (container ai-router)..."
    Enable-AiRouter
}
Import-AiSecrets (Join-Path $PACKAGE_DIR "import\secrets.env") -OnlyIfEmpty
$import9r = Join-Path $PACKAGE_DIR "import\9router.tar.gz"
if (Test-Path -LiteralPath $import9r) {
    $aiVol = "${COMPOSE_PROJECT}_ai_router_data"
    $aiImg = "fine-design/server:$NEW_VERSION"
    if (Test-VolumeEmpty $aiVol $aiImg) {
        Log "Khoi phuc cau hinh 9router tu goi cai..."
        if (-not (Restore-VolumeFromTar $aiVol (Join-Path $PACKAGE_DIR "import") "9router.tar.gz" $aiImg)) {
            Warn "Khoi phuc cau hinh 9router that bai - dang nhap lai provider tai dashboard 9router."
        }
    } else {
        Log "Da co cau hinh 9router - giu nguyen."
    }
}

# Nap du lieu nguon chi khi nguoi dung chon ro rang. Helper chay rieng de
# bat duoc exit code va rollback ca database, volumes va khoa ma hoa khi loi.
if ($ReplaceData) {
    $importScript = Join-Path $PACKAGE_DIR "windows\import-package-data.ps1"
    & powershell -NoProfile -ExecutionPolicy Bypass -File $importScript -ImportDir (Join-Path $PACKAGE_DIR "import")
    if ($LASTEXITCODE -ne 0) { Rollback-Upgrade }
}

# 4. Khoi dong phien ban moi va kiem tra
[void](Test-WebPortsFree)
Log "Khoi dong phien ban moi..."
Invoke-Dc up -d --remove-orphans

$srvOk = Wait-Healthy "server" 300
$webOk = $false
if ($srvOk) {
    $webOk = Wait-Healthy "web" 60
}

if (-not $srvOk -or -not $webOk) {
    Rollback-Upgrade
}

Log "Da nang cap thanh cong len $NEW_VERSION."
Log "Ban sao luu truoc nang cap: $BACKUP_PATH"
Log "Kiem tra nhanh: dang nhap trinh duyet, mo du an va kiem tra tag."
Log "Co the don dep ban rollback cu khi he thong da on dinh: $ROLLBACK_DIR"
