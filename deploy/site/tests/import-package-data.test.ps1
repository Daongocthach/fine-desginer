# Isolated behavior test: every Docker/config operation is mocked. No site data is modified.
$ErrorActionPreference = 'Stop'
$script:calls = [System.Collections.Generic.List[string]]::new()
$script:keys = [System.Collections.Generic.List[string]]::new()
function Test-Package { param($Dir) }
function Log { param($Message) }
function Warn { param($Message) Write-Output $Message }
function Get-EnvValue { param($Key, $File) return 'fixture-value' }
function Set-EnvValue { param($Key, $Value) $script:keys.Add($Key) }
function Wait-Healthy { param($Service, $Timeout) return $true }
function Invoke-Dc {
    $script:calls.Add(($args -join ' '))
    $global:LASTEXITCODE = 0
    if (($args -join ' ') -eq 'ps -q postgres') { return 'fixture-container' }
}
function docker { $script:calls.Add(('docker ' + ($args -join ' '))); $global:LASTEXITCODE = 0 }
$source = Get-Content -Raw (Join-Path $PSScriptRoot "../windows/import-package-data.ps1")
$source = $source.Replace('. (Join-Path $PSScriptRoot "common.ps1")', '')
& ([scriptblock]::Create($source)) -ImportDir ([System.IO.Path]::GetTempPath())
if ($script:calls[0] -ne 'stop web server') { throw 'Must stop before replacement' }
$all = $script:calls -join "`n"
if ($all.IndexOf('pg_restore --list') -gt $all.IndexOf('DROP DATABASE')) { throw 'Must validate before dropping database' }
if ($all -notmatch 'pg_restore -U fine -d fine_designer --no-owner --exit-on-error') { throw 'Missing database restore' }
if (($script:calls | Where-Object { $_ -match 'find /data -mindepth 1 -delete' }).Count -ne 2) { throw 'Must replace both volumes' }
if (($script:keys -join ',') -ne 'JWT_SECRET,DATABASE_CONNECTIONS_ENCRYPTION_KEY') { throw 'Must only replace source database secrets' }
Write-Output 'Import helper mocked behavior passed'
