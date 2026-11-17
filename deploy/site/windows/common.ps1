# common.ps1 - Ham dung chung cho cac script cai dat/van hanh FineDesign tren Windows.
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.

if (-not $env:FINE_HOME) {
    $FINE_HOME = "$($env:SystemDrive)\FINE-Site"
} else {
    $FINE_HOME = $env:FINE_HOME
}
$COMPOSE_PROJECT = "fine-design"
. (Join-Path $PSScriptRoot "docker-network.ps1")

function Log {
    param([string]$Message)
    Write-Host "[fine] $Message" -ForegroundColor Cyan
}

function Warn {
    param([string]$Message)
    Write-Host "[canh bao] $Message" -ForegroundColor Yellow
}

function Die {
    param([string]$Message)
    Write-Host "[loi] $Message" -ForegroundColor Red
    exit 1
}

function Require-Docker {
    $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
    if (-not $dockerCmd) {
        Die "Khong tim thay lenh 'docker'. Vui long cai dat Docker Desktop truoc."
    }

    # Kiem tra Docker daemon
    & cmd.exe /c "docker info >nul 2>&1"
    if ($LASTEXITCODE -ne 0) {
        $ddPath = "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
        if (Test-Path -LiteralPath $ddPath) {
            Log "Docker Desktop chua chay. Dang khoi dong Docker Desktop..."
            Start-Process -FilePath $ddPath
            $waited = 0
            $ready = $false
            while ($waited -lt 180) {
                Start-Sleep -Seconds 5
                $waited += 5
                & cmd.exe /c "docker info >nul 2>&1"
                if ($LASTEXITCODE -eq 0) {
                    $ready = $true
                    break
                }
                Write-Host -NoNewline "."
            }
            Write-Host ""
            if (-not $ready) {
                Die "Het thoi gian cho Docker daemon san sang (180s). Vui long kiem tra Docker Desktop."
            }
        } else {
            Die "Khong goi duoc Docker daemon va khong tim thay Docker Desktop tai '$ddPath'."
        }
    }

    & cmd.exe /c "docker compose version >nul 2>&1"
    if ($LASTEXITCODE -ne 0) {
        Die "Thieu Docker Compose v2 (lenh 'docker compose')."
    }
}

# Ham don gian (khong param/[Parameter]) de cac co nhu -d, -q, -T, -e duoc chuyen nguyen
# cho docker compose; ham "advanced" se hieu -d la -Debug.
function Invoke-Dc {
    if (($args -contains "up") -or ($args -contains "run")) { Resolve-DockerSubnet }
    $composeFile = Join-Path $FINE_HOME "docker-compose.yml"
    $envFile = Join-Path $FINE_HOME ".env"
    & docker compose --project-name $COMPOSE_PROJECT `
        --project-directory $FINE_HOME `
        -f $composeFile `
        --env-file $envFile `
        @args
}

function Get-EnvValue {
    param(
        [Parameter(Mandatory = $true)][string]$Key,
        [string]$File = ""
    )
    if (-not $File) {
        $File = Join-Path $FINE_HOME ".env"
    }
    if (-not (Test-Path -LiteralPath $File)) {
        return ""
    }
    $lines = [System.IO.File]::ReadAllLines($File)
    $val = ""
    $pattern = "^" + [regex]::Escape($Key) + "=(.*)$"
    foreach ($line in $lines) {
        if ($line -match $pattern) {
            $v = $matches[1].Trim()
            if ($v.StartsWith('"') -and $v.EndsWith('"') -and $v.Length -ge 2) {
                $v = $v.Substring(1, $v.Length - 2)
            } elseif ($v.StartsWith("'") -and $v.EndsWith("'") -and $v.Length -ge 2) {
                $v = $v.Substring(1, $v.Length - 2)
            }
            $val = $v
        }
    }
    return $val
}

function Set-EnvValue {
    param(
        [Parameter(Mandatory = $true)][string]$Key,
        [Parameter(Mandatory = $true)][string]$Value,
        [string]$File = ""
    )
    if (-not $File) {
        $File = Join-Path $FINE_HOME ".env"
    }
    $lines = @()
    if (Test-Path -LiteralPath $File) {
        $lines = [System.IO.File]::ReadAllLines($File)
    }
    $found = $false
    $newLines = New-Object System.Collections.Generic.List[string]
    $pattern = "^" + [regex]::Escape($Key) + "="
    foreach ($line in $lines) {
        if ($line -match $pattern) {
            $newLines.Add("$Key=`"$Value`"")
            $found = $true
        } else {
            $newLines.Add($line)
        }
    }
    if (-not $found) {
        $newLines.Add("$Key=`"$Value`"")
    }
    $content = ($newLines -join "`n") + "`n"
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($File, $content, $utf8NoBom)
}

function Wait-Healthy {
    param(
        [Parameter(Mandatory = $true)][string]$Service,
        [int]$Timeout = 180
    )
    $id = (Invoke-Dc ps -q $Service)
    if ($id) {
        $id = $id.Trim()
    }
    if (-not $id) {
        Warn "Service $Service chua chay."
        return $false
    }
    $waited = 0
    while ($waited -lt $Timeout) {
        $status = (& docker inspect -f "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}" $id)
        if ($status) {
            $status = $status.Trim()
        }
        if ($status -eq "healthy") {
            return $true
        }
        if ($status -eq "unhealthy" -or $status -eq "exited" -or $status -eq "dead") {
            Warn "Service ${Service}: $status"
            return $false
        }
        Start-Sleep -Seconds 3
        $waited += 3
    }
    Warn "Het thoi gian cho $Service healthy (${Timeout}s)"
    return $false
}

function Test-Package {
    param([Parameter(Mandatory = $true)][string]$Dir)
    $sumsFile = Join-Path $Dir "SHA256SUMS"
    if (-not (Test-Path -LiteralPath $sumsFile)) {
        Die "Khong thay ${sumsFile}: goi khong day du."
    }
    Log "Kiem tra checksum goi cai ($Dir)..."
    $lines = [System.IO.File]::ReadAllLines($sumsFile)
    foreach ($line in $lines) {
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
        $parts = $trimmed -split "\s+", 2
        if ($parts.Length -lt 2) { continue }
        $expectedHash = $parts[0].ToLower().Trim()
        $relPath = $parts[1].Trim()
        if ($relPath.StartsWith("./") -or $relPath.StartsWith(".\")) {
            $relPath = $relPath.Substring(2)
        }
        $normPath = $relPath.Replace('/', [System.IO.Path]::DirectorySeparatorChar)
        $targetPath = Join-Path $Dir $normPath
        if (-not (Test-Path -LiteralPath $targetPath)) {
            Die "Thieu file theo SHA256SUMS: $targetPath"
        }
        $actualHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $targetPath).Hash.ToLower()
        if ($actualHash -ne $expectedHash) {
            Die "Checksum khong khop: $relPath (ky vong $expectedHash, thuc te $actualHash). Goi bi sua hoac bi hong."
        }
    }
}

function Import-Images {
    param([Parameter(Mandatory = $true)][string]$Dir)
    $imageTar = Join-Path $Dir "images\fine-design-images.tar"
    if (-not (Test-Path -LiteralPath $imageTar)) {
        Die "Khong thay file images tai '$imageTar'."
    }
    Log "Nap Docker images (co the mat vai phut)..."
    & docker load -i $imageTar
    if ($LASTEXITCODE -ne 0) {
        Die "Nap Docker images that bai."
    }
}

function New-SiteCerts {
    $certsDir = Join-Path $FINE_HOME "certs"
    if (-not (Test-Path -LiteralPath $certsDir)) {
        New-Item -ItemType Directory -Path $certsDir -Force | Out-Null
    }
    $addresses = Get-EnvValue "SITE_ADDRESSES"
    if (-not $addresses) {
        Die "SITE_ADDRESSES trong trong .env"
    }
    $sanList = New-Object System.Collections.Generic.List[string]
    $list = $addresses -split ","
    foreach ($addr in $list) {
        $addr = $addr.Trim()
        if (-not $addr) { continue }
        if ($addr -match "^\d+\.\d+\.\d+\.\d+$") {
            $sanList.Add("IP:$addr")
        } else {
            $sanList.Add("DNS:$addr")
        }
    }
    $sanList.Add("DNS:localhost")
    $sanList.Add("IP:127.0.0.1")
    $san = $sanList -join ","

    $site = Get-EnvValue "SITE_NAME"
    if (-not $site) { $site = "site" }
    $version = Get-EnvValue "FINE_VERSION"
    $image = "fine-design/server:$version"

    Log "Tao chung chi HTTPS cho: $addresses"
    $script = @"
exec 2>gen-certs.log
if [ ! -f ca.key ]; then
  openssl req -x509 -newkey rsa:3072 -nodes -days 3650 -sha256 \
    -keyout ca.key -out ca.crt -subj "/CN=FineDesign CA - $site" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign"
fi
openssl req -newkey rsa:2048 -nodes -keyout server.key -out server.csr \
  -subj "/CN=FineDesign $site"
printf "subjectAltName=$san\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n" > server.ext
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
  -out server.crt -days 825 -sha256 -extfile server.ext
rm -f server.csr server.ext
chmod 600 ca.key server.key
chmod 644 ca.crt server.crt
"@
    # PS 5.1 lam hong dau " khi truyen tham so cho chuong trinh ngoai, nen ghi script ra file
    # (LF, khong BOM) trong thu muc certs roi chay file do trong container.
    $scriptFile = Join-Path $certsDir "gen-certs.sh"
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($scriptFile, ($script -replace "`r`n", "`n"), $utf8NoBom)
    & docker run --rm --network none --entrypoint= `
        -v "${certsDir}:/certs" -w /certs `
        $image sh -eu /certs/gen-certs.sh
    $certExit = $LASTEXITCODE
    Remove-Item -LiteralPath $scriptFile -Force -ErrorAction SilentlyContinue
    $certLog = Join-Path $certsDir "gen-certs.log"
    if ($certExit -ne 0 -or -not (Test-Path -LiteralPath (Join-Path $certsDir "server.crt"))) {
        if (Test-Path -LiteralPath $certLog) {
            Warn "Loi openssl (certs\gen-certs.log):"
            Get-Content -LiteralPath $certLog -Tail 20 | ForEach-Object { Write-Host "  $_" }
        }
        Die "Tao chung chi HTTPS that bai (ma $certExit)."
    }
    Remove-Item -LiteralPath $certLog -Force -ErrorAction SilentlyContinue
}

# Cong TCP dang LISTEN boi tien trinh khong phai Docker (cong cua chinh stack FINE khong tinh la bi chiem).
function Get-ForeignListenPorts {
    $ports = New-Object System.Collections.Generic.HashSet[int]
    try {
        $dockerNames = @("com.docker.backend", "com.docker.proxy", "wslrelay", "vpnkit", "docker-proxy", "dockerd")
        foreach ($c in (Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue)) {
            $name = ""
            try { $name = (Get-Process -Id $c.OwningProcess -ErrorAction Stop).ProcessName } catch {}
            if ($dockerNames -notcontains $name) { [void]$ports.Add([int]$c.LocalPort) }
        }
    } catch {}
    return ,$ports
}

# Dai cong Runtime rieng tung project (RUNTIME_PORT_FIRST..RUNTIME_PORT_LAST, mac dinh 9001-9050).
# -Relocate: dai chua tung dung (cai moi / lan dau len ban co tinh nang nay) -> neu bi chiem thi tu doi
# sang dai trong cung kich thuoc. Khong -Relocate: project co the da gan cong trong dai -> chi canh bao.
function Resolve-RuntimePortRange {
    param([switch]$Relocate)
    $first = 9001
    $last = 9050
    $f = Get-EnvValue "RUNTIME_PORT_FIRST"
    $l = Get-EnvValue "RUNTIME_PORT_LAST"
    if ($f -match '^\d+$' -and $l -match '^\d+$') { $first = [int]$f; $last = [int]$l }
    $size = $last - $first + 1
    $busy = Get-ForeignListenPorts
    $taken = @($first..$last | Where-Object { $busy.Contains($_) })
    if ($taken.Count -eq 0) {
        Set-EnvValue "RUNTIME_PORT_FIRST" "$first"
        Set-EnvValue "RUNTIME_PORT_LAST" "$last"
        return
    }
    $list = ($taken | Select-Object -First 5) -join ", "
    if (-not $Relocate) {
        Warn "Cong Runtime $list (dai $first-$last) dang bi chuong trinh khac chiem: container web se KHONG khoi dong duoc. Tat chuong trinh do, hoac doi RUNTIME_PORT_FIRST/LAST trong .env roi gan lai cong cho cac project."
        return
    }
    for ($start = $first + 100; $start + $size - 1 -le 65000; $start += 100) {
        $end = $start + $size - 1
        if (-not @($start..$end | Where-Object { $busy.Contains($_) })) {
            Warn "Cong Runtime $list dang bi chiem. Doi dai cong Runtime sang $start-$end."
            Set-EnvValue "RUNTIME_PORT_FIRST" "$start"
            Set-EnvValue "RUNTIME_PORT_LAST" "$end"
            return
        }
    }
    Die "Khong tim duoc dai $size cong trong cho Runtime. Dat RUNTIME_PORT_FIRST/LAST trong .env bang tay."
}

# Cong web HTTP_PORT/HTTPS_PORT (mac dinh 18080/18443). Cong nao bi chuong trinh khac chiem
# thi tim cong trong ke tiep (+1..+200), khong trung cong con lai va dai cong Runtime.
# Chi dung luc cai moi; ban dang chay doi cong se lam hong dia chi/shortcut ma may tram da luu.
function Resolve-WebPorts {
    $busy = Get-ForeignListenPorts
    $rtFirst = 9001
    $rtLast = 9050
    $f = Get-EnvValue "RUNTIME_PORT_FIRST"
    $l = Get-EnvValue "RUNTIME_PORT_LAST"
    if ($f -match '^\d+$' -and $l -match '^\d+$') { $rtFirst = [int]$f; $rtLast = [int]$l }
    $taken = New-Object System.Collections.Generic.HashSet[int]
    foreach ($pair in @(@("HTTP_PORT", 18080), @("HTTPS_PORT", 18443))) {
        $key = $pair[0]
        $port = $pair[1]
        $v = Get-EnvValue $key
        if ($v -match '^\d+$') { $port = [int]$v }
        $chosen = $port
        $tries = 0
        while ($busy.Contains($chosen) -or $taken.Contains($chosen) -or ($chosen -ge $rtFirst -and $chosen -le $rtLast)) {
            $chosen++
            $tries++
            if ($tries -gt 200 -or $chosen -gt 65000) {
                Die "Khong tim duoc cong trong cho $key (thu tu $port). Dat $key trong .env bang tay."
            }
        }
        if ($chosen -ne $port) {
            Warn "Cong $port dang bi chuong trinh khac chiem. Dung $key=$chosen."
        }
        Set-EnvValue $key "$chosen"
        [void]$taken.Add($chosen)
    }
}

# Canh bao (khong tu doi) khi cong web cua ban dang chay bi chuong trinh khac chiem.
function Test-WebPortsFree {
    $busy = Get-ForeignListenPorts
    $ok = $true
    foreach ($key in @("HTTP_PORT", "HTTPS_PORT")) {
        $v = Get-EnvValue $key
        if ($v -match '^\d+$' -and $busy.Contains([int]$v)) {
            Warn "Cong $v ($key) dang bi chuong trinh khac chiem: container web se KHONG khoi dong duoc."
            Warn "Tat chuong trinh do, hoac doi $key trong $FINE_HOME\.env (nho cap nhat CORS_ORIGINS cung cong)."
            $ok = $false
        }
    }
    return $ok
}

# Dia chi may nay: localhost, ten may va moi IPv4 LAN (bo loopback, link-local, dai 172.16-31 cua Docker/WSL).
function Get-LocalAddresses {
    $list = New-Object System.Collections.Generic.List[string]
    $list.Add("localhost")
    if ($env:COMPUTERNAME) { $list.Add($env:COMPUTERNAME) }
    try {
        $netIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object {
                $_.IPAddress -notlike "127.*" -and
                $_.IPAddress -notlike "169.254.*" -and
                $_.IPAddress -notmatch "^172\.(1[6-9]|2[0-9]|3[0-1])\."
            }
        foreach ($nip in $netIps) {
            if ($nip.IPAddress -and -not $list.Contains($nip.IPAddress)) { $list.Add($nip.IPAddress) }
        }
    } catch {}
    return ,$list
}

# May co IP/ten moi chua nam trong SITE_ADDRESSES (doi mang, DHCP...): them vao va cap lai
# chung chi server (giu CA nen may tram khong phai cai lai). Tra ve $true neu da cap lai.
function Sync-SiteAddresses {
    $current = New-Object System.Collections.Generic.List[string]
    foreach ($a in ((Get-EnvValue "SITE_ADDRESSES") -split ",")) {
        $a = $a.Trim()
        if ($a -and -not $current.Contains($a)) { $current.Add($a) }
    }
    $added = @()
    foreach ($a in (Get-LocalAddresses)) {
        if (-not $current.Contains($a)) { $current.Add($a); $added += $a }
    }
    if ($added.Count -eq 0) { return $false }
    Log "Phat hien dia chi moi: $($added -join ', '). Cap lai chung chi HTTPS..."
    Set-EnvValue "SITE_ADDRESSES" ($current -join ",")
    Set-EnvValue "CORS_ORIGINS" (Get-CorsOrigins)
    New-SiteCerts | Out-Host
    return $true
}

# FINE_TLS=on -> HTTPS; con lai (mac dinh off) -> HTTP thuan, khong can chung chi.
function Test-TlsEnabled {
    return ((Get-EnvValue "FINE_TLS").ToLower() -in @("on", "true", "1", "yes"))
}

# Dia chi truy cap (CORS_ORIGINS) tu SITE_ADDRESSES + FINE_TLS + HTTP_PORT/HTTPS_PORT.
function Get-CorsOrigins {
    $addresses = Get-EnvValue "SITE_ADDRESSES"
    if (Test-TlsEnabled) {
        $scheme = "https"; $defaultPort = "443"; $port = Get-EnvValue "HTTPS_PORT"
    } else {
        $scheme = "http"; $defaultPort = "80"; $port = Get-EnvValue "HTTP_PORT"
    }
    $list = $addresses -split ","
    $origins = New-Object System.Collections.Generic.List[string]
    foreach ($addr in $list) {
        $addr = $addr.Trim()
        if (-not $addr) { continue }
        if (-not $port -or $port -eq $defaultPort) {
            $origins.Add("${scheme}://$addr")
        } else {
            $origins.Add("${scheme}://${addr}:${port}")
        }
    }
    return ($origins -join ",")
}

function Test-VolumeExists {
    param([string]$Name)
    & cmd.exe /c "docker volume inspect $Name >nul 2>&1"
    return ($LASTEXITCODE -eq 0)
}

# Volume trong (hoac chua co) -> $true. Image dung de chay lenh ls.
function Test-VolumeEmpty {
    param([string]$Name, [string]$Image)
    $out = & docker run --rm --network none --entrypoint= -v "${Name}:/data:ro" $Image ls -A /data
    return (-not $out)
}

# Xoa noi dung volume roi giai nen <Dir>\<File> (tar.gz) vao, chown cho user node (1000).
function Restore-VolumeFromTar {
    param([string]$Name, [string]$Dir, [string]$File, [string]$Image)
    & docker run --rm --network none --entrypoint= --user 0:0 `
        -v "${Name}:/data" -v "${Dir}:/src:ro" `
        $Image sh -eu -c "find /data -mindepth 1 -delete && tar -xzf /src/$File -C /data && chown -R 1000:1000 /data" | Out-Host
    return ($LASTEXITCODE -eq 0)
}

# Bat container ai-router (9router): them profile "ai" va tro server sang no.
function Enable-AiRouter {
    $list = New-Object System.Collections.Generic.List[string]
    foreach ($p in ((Get-EnvValue "COMPOSE_PROFILES") -split ",")) {
        $p = $p.Trim()
        if ($p -and -not $list.Contains($p)) { $list.Add($p) }
    }
    if (-not $list.Contains("ai")) { $list.Add("ai") }
    Set-EnvValue "COMPOSE_PROFILES" ($list -join ",")
    Set-EnvValue "AI_BASE_URL" "http://ai-router:20128/v1"
}

# Lay AI_API_KEY / AI_MODEL / AI_ROUTER_PASSWORD tu file secrets.env cua goi cai.
function Import-AiSecrets {
    param([string]$SecretsFile, [switch]$OnlyIfEmpty)
    if (-not (Test-Path -LiteralPath $SecretsFile)) { return }
    foreach ($k in @("AI_API_KEY", "AI_MODEL", "AI_ROUTER_PASSWORD")) {
        $v = Get-EnvValue $k $SecretsFile
        if (-not $v) { continue }
        if ($OnlyIfEmpty -and (Get-EnvValue $k)) { continue }
        Set-EnvValue $k $v
        Log "Da dat $k tu goi cai."
    }
}
