# update-online.ps1 - Cap nhat FINE Designer qua mang tu container registry (ghcr.io)
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.

param(
    [switch]$Yes
)

. (Join-Path $PSScriptRoot "common.ps1")

Require-Docker

$envFile = Join-Path $FINE_HOME ".env"
if (-not (Test-Path -LiteralPath $envFile)) {
    Die "Chua co ban cai tai $FINE_HOME. Dung CAI-DAT.bat de cai dat truoc."
}

# 2. Doc hoac thiet lap FINE_REGISTRY
$reg = Get-EnvValue "FINE_REGISTRY"
if (-not $reg) {
    $reg = "ghcr.io/daongocthach"
    Set-EnvValue "FINE_REGISTRY" $reg
    Log "Da thiet lap FINE_REGISTRY=$reg trong .env"
}

# 3. Pull image server:latest de kiem tra phien ban
Log "Kiem tra phien ban moi tu registry $reg..."
& docker pull "$reg/fine-designer-server:latest"
if ($LASTEXITCODE -ne 0) {
    $regHost = ($reg -split "/")[0]
    Warn "Khong the tai image tu $reg."
    Write-Host ""
    Write-Host "Huong dan dang nhap registry $regHost :" -ForegroundColor Yellow
    Write-Host "  - Username: tai khoan tren registry (GitHub / GitLab)" -ForegroundColor Yellow
    Write-Host "  - Password: token CHI DOC (GitHub: read:packages, GitLab deploy token: read_registry)" -ForegroundColor Yellow
    Write-Host ""
    Log "Chay dang nhap vao $regHost..."
    & docker login $regHost
    if ($LASTEXITCODE -ne 0) {
        Die "Dang nhap $regHost that bai."
    }
    Log "Thu tai lai image sau khi dang nhap..."
    & docker pull "$reg/fine-designer-server:latest"
    if ($LASTEXITCODE -ne 0) {
        Die "Van khong the tai image tu $reg sau khi dang nhap."
    }
}

# 4. Doc nhan org.opencontainers.image.version
# PS 5.1 lam hong dau ngoac kep trong template --format nen dung template khong co ngoac kep
$rawLabels = (& docker image inspect --format="{{json .Config.Labels}}" "$reg/fine-designer-server:latest")
$ver = ""
if ($rawLabels) {
    try {
        $jsonStr = ($rawLabels -join "`n").Trim()
        $labelsObj = $jsonStr | ConvertFrom-Json
        if ($labelsObj -and $labelsObj."org.opencontainers.image.version") {
            $ver = ($labelsObj."org.opencontainers.image.version").ToString().Trim()
        }
    } catch {
        Warn "Loi phan tich nhan tu image: $_"
    }
}

if (-not $ver) {
    Die "Khong doc duoc phien ban (nhan org.opencontainers.image.version) tu image $reg/fine-designer-server:latest."
}

$curVer = Get-EnvValue "FINE_VERSION"
if ($ver -eq $curVer) {
    Log "Da la ban moi nhat ($curVer)."
    exit 0
}

# 8. Hoi truoc khi chay tru khi -Yes
Log "Phat hien phien ban moi: $ver (phien ban hien tai: $curVer)"
if (-not $Yes) {
    $ans = Read-Host "Cap nhat $curVer -> $ver? He thong se dung vai phut. [y/N]"
    if ($ans -notmatch "^[yY]$") {
        Die "Da huy cap nhat."
    }
}

# 5. Pull ca 2 image va tag thanh ten local
Log "Tai image server phien ban $ver..."
& docker pull "$reg/fine-designer-server:$ver"
if ($LASTEXITCODE -ne 0) {
    Die "Khong the tai image $reg/fine-designer-server:$ver."
}

Log "Tai image web phien ban $ver..."
& docker pull "$reg/fine-designer-web:$ver"
if ($LASTEXITCODE -ne 0) {
    Die "Khong the tai image $reg/fine-designer-web:$ver."
}

Log "Gan tag image sang fine-designer/server:${ver} va web:${ver}..."
& docker tag "$reg/fine-designer-server:$ver" "fine-designer/server:$ver"
if ($LASTEXITCODE -ne 0) {
    Die "Gan tag fine-designer/server:$ver that bai."
}
& docker tag "$reg/fine-designer-web:$ver" "fine-designer/web:$ver"
if ($LASTEXITCODE -ne 0) {
    Die "Gan tag fine-designer/web:$ver that bai."
}

Log "Tai image ai-router phien ban $ver..."
& docker pull "$reg/fine-designer-ai-router:$ver"
if ($LASTEXITCODE -ne 0) {
    Die "Khong the tai image $reg/fine-designer-ai-router:$ver."
}
& docker tag "$reg/fine-designer-ai-router:$ver" "fine-designer/ai-router:$ver"
if ($LASTEXITCODE -ne 0) {
    Die "Gan tag fine-designer/ai-router:$ver that bai."
}

# 6. Tao thu muc tam, extract site-bundle tu image server va ghi VERSION
$tmpDir = Join-Path $env:TEMP "fine-update-$ver"
if (Test-Path -LiteralPath $tmpDir) {
    Remove-Item -LiteralPath $tmpDir -Recurse -Force
}
New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

Log "Trich xuat bo bundle tu image server..."
$containerId = (& docker create "fine-designer/server:$ver")
if ($LASTEXITCODE -ne 0 -or -not $containerId) {
    Die "Khong the tao container tam tu image fine-designer/server:$ver."
}
$containerId = $containerId.Trim()

try {
    & docker cp "${containerId}:/app/site-bundle/." $tmpDir
    if ($LASTEXITCODE -ne 0) {
        Die "Khong the chep site-bundle tu container vao $tmpDir."
    }
} finally {
    & cmd.exe /c "docker rm -f $containerId >nul 2>&1"
}

$versionFile = Join-Path $tmpDir "VERSION"
$asciiEncoding = [System.Text.Encoding]::ASCII
[System.IO.File]::WriteAllText($versionFile, "$ver`n", $asciiEncoding)

# 7. Goi upgrade.ps1 moi tu site-bundle
$upgradeScript = Join-Path $tmpDir "windows\upgrade.ps1"
if (-not (Test-Path -LiteralPath $upgradeScript)) {
    Die "Khong tim thay windows\upgrade.ps1 trong site-bundle."
}

Log "Chay quy trinh nang cap voi upgrade.ps1 tu ban moi..."
$exitCode = 0
try {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $upgradeScript -PackageDir $tmpDir -NoImages -Yes
    $exitCode = $LASTEXITCODE
} finally {
    Log "Don dep thu muc tam $tmpDir..."
    Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
}

exit $exitCode
