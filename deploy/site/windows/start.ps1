# start.ps1 - Khoi dong FineDesign va mo trinh duyet tren Windows
# Tuong thich PowerShell 5.1 tro len. Chi dung ky tu ASCII.

. (Join-Path $PSScriptRoot "common.ps1")

Require-Docker

$envFile = Join-Path $FINE_HOME ".env"
if (-not (Test-Path -LiteralPath $envFile)) {
    Die "Khong tim thay ban cai tai $FINE_HOME. Vui long chay CAI-DAT.bat truoc."
}

[void](Test-WebPortsFree)
$certsRenewed = Sync-SiteAddresses
# Dia chi mo trinh duyet theo FINE_TLS hien tai (doi FINE_TLS trong .env roi chay lai la du).
Set-EnvValue "CORS_ORIGINS" (Get-CorsOrigins)
Log "Khoi dong FineDesign..."
Invoke-Dc up -d
if ($certsRenewed) {
    # nginx chi doc chung chi luc khoi dong.
    Invoke-Dc restart web | Out-Null
}

if (-not (Wait-Healthy "server" 240)) {
    Die "Server khong healthy. Xem: docker compose logs server"
}
if (-not (Wait-Healthy "web" 60)) {
    Die "Web (nginx) khong healthy. Xem: docker compose logs web"
}

$corsOrigins = Get-EnvValue "CORS_ORIGINS"
$firstAddress = ($corsOrigins -split ",")[0].Trim()
if ($firstAddress) {
    Log "Mo trinh duyet tai: $firstAddress"
    Start-Process $firstAddress
}
