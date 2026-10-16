param([string]$InterfaceAlias = 'WLAN', [switch]$AllowPublicNetwork, [switch]$Disable)
$ErrorActionPreference = 'Stop'
$ruleName = 'TravelJournal-Vite-LocalSubnet'
if ($Disable) {
    Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    Write-Output 'TravelJournal LAN firewall rule removed.'
    exit
}
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw 'Run this script once in an administrator PowerShell to add the scoped LAN rule.' }
$address = Get-NetIPAddress -InterfaceAlias $InterfaceAlias -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -notlike '127.*' } | Select-Object -First 1
if (-not $address) { throw "No usable IPv4 address on $InterfaceAlias" }
$nodePath = (Get-Command node.exe).Source
$existing = Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue
if ($existing) {
    $existing | Remove-NetFirewallRule
}
$profiles = if ($AllowPublicNetwork) { @('Private', 'Public') } else { @('Private') }
New-NetFirewallRule -Name $ruleName -DisplayName 'TravelJournal Vite - same subnet only' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5173 -RemoteAddress LocalSubnet -InterfaceAlias $InterfaceAlias -Profile $profiles -Program $nodePath | Out-Null
Write-Output "LAN rule ready: TCP 5173 on $InterfaceAlias, LocalSubnet only; profiles: $profiles."
Write-Output "Start frontend with ./scripts/start-frontend.ps1 -Lan, then open http://$($address.IPAddress):5173/"
