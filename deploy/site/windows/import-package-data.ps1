# Internal helper: upgrade.ps1 has already confirmed replacement and made a backup.
param([Parameter(Mandatory = $true)][string]$ImportDir)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

try {
    $ImportDir = (Resolve-Path -LiteralPath $ImportDir).Path
    Test-Package $ImportDir
    $secretsFile = Join-Path $ImportDir "secrets.env"
    foreach ($key in @("JWT_SECRET", "DATABASE_CONNECTIONS_ENCRYPTION_KEY")) {
        $value = Get-EnvValue $key $secretsFile
        if (-not $value) { throw "Import thieu khoa $key" }
    }

    Log "Dung web va server truoc khi ghi de du lieu..."
    Invoke-Dc stop web server
    if ($LASTEXITCODE -ne 0) { throw "Khong dung duoc ung dung" }
    Invoke-Dc up -d postgres
    if ($LASTEXITCODE -ne 0 -or -not (Wait-Healthy "postgres" 120)) {
        throw "PostgreSQL khong san sang"
    }

    $pgId = (Invoke-Dc ps -q postgres).Trim()
    $dumpFile = Join-Path $ImportDir "database.dump"
    & docker cp $dumpFile "${pgId}:/tmp/import_package.dump"
    if ($LASTEXITCODE -ne 0) { throw "Copy database.dump that bai" }
    # Validate the archive before removing the destination database.
    Invoke-Dc exec -T postgres pg_restore --list /tmp/import_package.dump | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Database dump khong hop le" }

    Invoke-Dc exec -T postgres psql -U fine -d postgres -v ON_ERROR_STOP=1 -q `
        -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'fine_designer' AND pid <> pg_backend_pid();" `
        -c "DROP DATABASE IF EXISTS fine_designer;" `
        -c "CREATE DATABASE fine_designer OWNER fine;"
    if ($LASTEXITCODE -ne 0) { throw "Khoi tao lai database that bai" }
    Invoke-Dc exec -T postgres pg_restore -U fine -d fine_designer --no-owner --exit-on-error /tmp/import_package.dump
    $restoreExit = $LASTEXITCODE
    Invoke-Dc exec -T postgres rm -f /tmp/import_package.dump
    if ($restoreExit -ne 0) { throw "Khoi phuc database that bai" }

    $version = Get-EnvValue "FINE_VERSION"
    $image = "fine-designer/server:$version"
    foreach ($vol in @("uploads", "storage")) {
        Log "Thay du lieu volume $vol..."
        $fullVol = "${COMPOSE_PROJECT}_${vol}"
        & docker run --rm --network none --entrypoint= --user 0:0 `
            -v "${fullVol}:/data" -v "${ImportDir}:/import:ro" `
            $image sh -eu -c "tar -tzf /import/$vol.tar.gz >/dev/null && find /data -mindepth 1 -delete && tar -xzf /import/$vol.tar.gz -C /data && chown -R 1000:1000 /data"
        if ($LASTEXITCODE -ne 0) { throw "Khoi phuc volume $vol that bai" }
    }

    # Database credentials must use the source encryption key. Keep site networking,
    # PostgreSQL password, HTTPS certificates and existing AI configuration intact.
    foreach ($key in @("JWT_SECRET", "DATABASE_CONNECTIONS_ENCRYPTION_KEY")) {
        Set-EnvValue $key (Get-EnvValue $key $secretsFile)
    }
    Log "Da nap database, uploads, storage va khoa ma hoa tu goi."
} catch {
    Warn "Nhap du lieu that bai: $($_.Exception.Message)"
    exit 1
}
