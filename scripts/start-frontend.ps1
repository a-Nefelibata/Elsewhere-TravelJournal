param([switch]$Lan, [switch]$AllowPublicNetwork, [string]$InterfaceAlias = 'WLAN')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
if ($AllowPublicNetwork -and -not $Lan) { throw 'Use -AllowPublicNetwork together with -Lan.' }
if ($Lan) {
    $network = Get-NetConnectionProfile -InterfaceAlias $InterfaceAlias -ErrorAction Stop
    if ($network.NetworkCategory -eq 'Public' -and -not $AllowPublicNetwork) {
        throw 'Public Wi-Fi: keep localhost by default. To explicitly test here, use -Lan -AllowPublicNetwork and the matching scoped firewall rule.'
    }
}
Set-Location (Join-Path $projectRoot 'frontend')
if ($Lan) { npm run dev:lan } else { npm run dev }
exit $LASTEXITCODE
