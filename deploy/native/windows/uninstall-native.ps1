param(
  [Parameter(Mandatory = $true)][string]$AppDir
)

$ErrorActionPreference = "SilentlyContinue"
$ServicesDir = Join-Path $AppDir "services"

foreach ($id in @("FineDesign-Web", "FineDesign-Server", "FineDesign-AIRouter", "FineDesign-PG")) {
  $svc = Get-Service -Name $id -ErrorAction SilentlyContinue
  if ($svc) {
    Stop-Service -Name $id -Force -ErrorAction SilentlyContinue
    $svcExe = Join-Path $ServicesDir "$id.exe"
    if (Test-Path $svcExe) {
      & $svcExe uninstall | Out-Null
    } else {
      sc.exe delete $id | Out-Null
    }
  }
}

Get-NetFirewallRule -DisplayName "FineDesign *" -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue
