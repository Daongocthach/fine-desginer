# docker-network.ps1 - Tranh trung dai IP mang Docker cua FineDesign voi mang Docker khac.
# Duoc nap tu common.ps1. Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.

function ConvertTo-IpRange {
    param([string]$Cidr)
    if ($Cidr -notmatch '^(\d+)\.(\d+)\.(\d+)\.(\d+)/(\d+)$') { return $null }
    $ip = ([uint64]$matches[1] -shl 24) + ([uint64]$matches[2] -shl 16) + ([uint64]$matches[3] -shl 8) + [uint64]$matches[4]
    $size = [uint64][math]::Pow(2, 32 - [int]$matches[5])
    $start = $ip - ($ip % $size)
    return @($start, ($start + $size - 1))
}

function Test-CidrOverlap {
    param([string]$A, [string]$B)
    $ra = ConvertTo-IpRange $A
    $rb = ConvertTo-IpRange $B
    if (-not $ra -or -not $rb) { return $false }
    return ($ra[0] -le $rb[1]) -and ($rb[0] -le $ra[1])
}

# Mang Docker cua FineDesign (FINE_DOCKER_SUBNET, mac dinh 10.254.254.0/24) chua co ma dai IP
# da bi mang Docker khac chiem ("Pool overlaps"): xoa mang FineDesign cu khong con container,
# neu van trung thi doi sang dai 10.254.x.0/24 con trong.
function Resolve-DockerSubnet {
    $netName = "${COMPOSE_PROJECT}_default"
    & cmd.exe /c "docker network inspect $netName >nul 2>&1"
    if ($LASTEXITCODE -eq 0) { return }
    $subnet = Get-EnvValue "FINE_DOCKER_SUBNET"
    if (-not $subnet) { $subnet = "10.254.254.0/24" }

    $nets = @()
    foreach ($line in @(& docker network ls --format "{{.Name}}")) {
        $name = "$line".Trim()
        if (-not $name -or @("bridge", "host", "none") -contains $name) { continue }
        $subs = (& docker network inspect $name --format "{{range .IPAM.Config}}{{.Subnet}} {{end}}" 2>$null)
        $count = (& docker network inspect $name --format "{{len .Containers}}" 2>$null)
        $nets += [pscustomobject]@{ Name = $name; Subnets = @("$subs".Trim() -split "\s+" | Where-Object { $_ }); Containers = [int]("0" + "$count".Trim()) }
    }
    $bridgeSub = (& docker network inspect bridge --format "{{range .IPAM.Config}}{{.Subnet}} {{end}}" 2>$null)
    $nets += [pscustomobject]@{ Name = "bridge"; Subnets = @("$bridgeSub".Trim() -split "\s+" | Where-Object { $_ }); Containers = 1 }

    $remaining = @()
    foreach ($n in $nets) {
        if (-not ($n.Subnets | Where-Object { Test-CidrOverlap $_ $subnet })) { $remaining += $n; continue }
        if ($n.Name -like "fine-design*" -and $n.Containers -eq 0) {
            Log "Xoa mang Docker cu '$($n.Name)' dang chiem dai $subnet..."
            & cmd.exe /c "docker network rm $($n.Name) >nul 2>&1"
            if ($LASTEXITCODE -eq 0) { continue }
        }
        $remaining += $n
    }
    $used = @($remaining | ForEach-Object { $_.Subnets })
    if (-not ($used | Where-Object { Test-CidrOverlap $_ $subnet })) { return }

    for ($i = 254; $i -ge 1; $i--) {
        $candidate = "10.254.$i.0/24"
        if (-not ($used | Where-Object { Test-CidrOverlap $_ $candidate })) {
            $owner = ($remaining | Where-Object { $_.Subnets | Where-Object { Test-CidrOverlap $_ $subnet } } | Select-Object -First 1).Name
            Warn "Dai mang $subnet da bi mang Docker '$owner' dung. Doi FINE_DOCKER_SUBNET sang $candidate."
            Set-EnvValue "FINE_DOCKER_SUBNET" $candidate
            return
        }
    }
    Warn "Khong tim duoc dai mang trong trong 10.254.x.0/24. Dat FINE_DOCKER_SUBNET trong .env bang tay."
}
