#Requires -Version 5.1
<#
.SYNOPSIS
  Collects system diagnostics for ReproDesk troubleshooting snapshots.

.DESCRIPTION
  Gathers OS, network, storage, services, and software info into reprodesk-report.json.
  Run as the affected user (no admin required for most data).

.EXAMPLE
  .\Collect-ReproDesk.ps1
  .\Collect-ReproDesk.ps1 -OutputPath "C:\Users\Public\reprodesk-report.json"
#>
param(
  [string]$OutputPath = $(Join-Path ([Environment]::GetFolderPath("Desktop")) "reprodesk-report.json")
)

$ErrorActionPreference = "SilentlyContinue"
$CollectorVersion = "1.0.0"

function Get-RoundNumber([double]$Value, [int]$Digits = 2) {
  return [math]::Round($Value, $Digits)
}

function Invoke-CommandOutput([string]$Command) {
  try {
    return (Invoke-Expression $Command 2>&1 | Out-String).Trim()
  } catch {
    return "Error: $($_.Exception.Message)"
  }
}

function Get-PingResult([string]$Target) {
  $result = @{
    target  = $Target
    success = $false
    avgMs   = $null
    error   = $null
  }
  try {
    $ping = Test-Connection -ComputerName $Target -Count 2 -ErrorAction Stop
    $result.success = $true
    $times = @($ping | ForEach-Object { $_.ResponseTime })
    if ($times.Count -gt 0) {
      $result.avgMs = [int](($times | Measure-Object -Average).Average)
    }
  } catch {
    $result.error = $_.Exception.Message
  }
  return $result
}

# --- System ---
$os = Get-CimInstance Win32_OperatingSystem
$cs = Get-CimInstance Win32_ComputerSystem
$bootTime = $os.LastBootUpTime
$uptimeHours = if ($bootTime) {
  Get-RoundNumber ((Get-Date) - $bootTime).TotalHours 1
} else { 0 }

$totalMemoryGb = $null
if ($cs.TotalPhysicalMemory) {
  $totalMemoryGb = Get-RoundNumber ($cs.TotalPhysicalMemory / 1GB)
}

# --- Network adapters ---
$adapters = @()
$dnsSet = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)

Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object {
  $adapter = $_
  $ipConfig = Get-NetIPConfiguration -InterfaceIndex $adapter.ifIndex -ErrorAction SilentlyContinue
  $ipv4 = @()
  $ipv6 = @()
  $gateway = $null
  $adapterDns = @()

  if ($ipConfig) {
    $ipv4 = @($ipConfig.IPv4Address | ForEach-Object { $_.IPAddress } | Where-Object { $_ })
    $ipv6 = @($ipConfig.IPv6Address | ForEach-Object { $_.IPAddress } | Where-Object { $_ })
    if ($ipConfig.IPv4DefaultGateway) {
      $gateway = $ipConfig.IPv4DefaultGateway.NextHop
    }
    $adapterDns = @($ipConfig.DnsServer.ServerAddresses | Where-Object { $_ })
    foreach ($d in $adapterDns) { [void]$dnsSet.Add($d) }
  }

  $adapters += @{
    name        = $adapter.Name
    description = $adapter.InterfaceDescription
    status      = $adapter.Status
    macAddress  = $adapter.MacAddress
    ipv4        = $ipv4
    ipv6        = $ipv6
    dnsServers  = $adapterDns
    gateway     = $gateway
  }
}

# Fallback DNS from ipconfig
if ($dnsSet.Count -eq 0) {
  $ipconfig = ipconfig /all 2>&1 | Out-String
  $matches = [regex]::Matches($ipconfig, "DNS Servers[^\:]*:\s*([0-9a-fA-F\.\:]+)")
  foreach ($m in $matches) {
    [void]$dnsSet.Add($m.Groups[1].Value.Trim())
  }
}

$pingTargets = @("8.8.8.8", "1.1.1.1")
$hostname = $env:COMPUTERNAME
if ($hostname) { $pingTargets += $hostname }
$pingResults = $pingTargets | ForEach-Object { Get-PingResult $_ }

# --- Storage ---
$drives = @()
Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object {
  $totalGb = Get-RoundNumber ($_.Size / 1GB)
  $freeGb = Get-RoundNumber ($_.FreeSpace / 1GB)
  $usedPercent = 0
  if ($_.Size -gt 0) {
    $usedPercent = [int][math]::Round((($_.Size - $_.FreeSpace) / $_.Size) * 100)
  }
  $drives += @{
    drive       = $_.DeviceID
    totalGb     = $totalGb
    freeGb      = $freeGb
    usedPercent = $usedPercent
  }
}

# --- Critical services ---
$serviceNames = @("Spooler", "Dnscache", "Dhcp", "Netman", "RemoteAccess", "wuauserv", "BITS")
$criticalServices = @()
foreach ($name in $serviceNames) {
  $svc = Get-Service -Name $name -ErrorAction SilentlyContinue
  if ($svc) {
    $criticalServices += @{
      name        = $svc.Name
      displayName = $svc.DisplayName
      status      = $svc.Status.ToString()
      startType   = $svc.StartType.ToString()
    }
  }
}

# --- Installed software (top 80 by name) ---
$installedApps = @()
$uninstallKeys = @(
  "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
  "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*",
  "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*"
)
$seenApps = @{}
foreach ($key in $uninstallKeys) {
  Get-ItemProperty $key -ErrorAction SilentlyContinue | ForEach-Object {
    $name = $_.DisplayName
    if (-not $name -or $seenApps.ContainsKey($name)) { return }
    $seenApps[$name] = $true
    $installedApps += @{
      name      = $name
      version   = $_.DisplayVersion
      publisher = $_.Publisher
    }
  }
}
$installedApps = $installedApps | Sort-Object { $_.name } | Select-Object -First 80

# --- Raw command output ---
$raw = @{
  ipconfig       = (ipconfig /all 2>&1 | Out-String).Trim()
  systeminfo     = (systeminfo 2>&1 | Out-String).Trim()
  netshInterface = (netsh interface show interface 2>&1 | Out-String).Trim()
  routePrint     = (route print 2>&1 | Out-String).Trim()
  recentErrors   = ""
}

try {
  $events = Get-WinEvent -FilterHashtable @{
    LogName   = "System"
    Level     = 2,3
    StartTime = (Get-Date).AddDays(-1)
  } -MaxEvents 25 -ErrorAction Stop
  $raw.recentErrors = ($events | ForEach-Object {
    "$($_.TimeCreated.ToString('yyyy-MM-dd HH:mm')) [$($_.Id)] $($_.ProviderName): $($_.Message.Split("`n")[0])"
  }) -join "`n"
} catch {
  $raw.recentErrors = "Unable to read System event log (may require elevation)."
}

$report = @{
  schemaVersion = 1
  meta          = @{
    collectedAt      = (Get-Date).ToUniversalTime().ToString("o")
    hostname         = $env:COMPUTERNAME
    collectorVersion = $CollectorVersion
    username         = $env:USERNAME
    platform         = "windows"
  }
  system        = @{
    osName          = $os.Caption
    osVersion       = $os.Version
    osBuild         = $os.BuildNumber
    manufacturer    = $cs.Manufacturer
    model           = $cs.Model
    processor       = ($cs | Select-Object -ExpandProperty SystemSKUNumber -ErrorAction SilentlyContinue)
    totalMemoryGb   = $totalMemoryGb
    uptimeHours     = $uptimeHours
    lastBoot        = if ($bootTime) { $bootTime.ToUniversalTime().ToString("o") } else { $null }
  }
  network       = @{
    adapters    = $adapters
    dnsServers  = @($dnsSet)
    pingResults = $pingResults
  }
  storage       = @{ drives = $drives }
  software      = @{ installedApps = $installedApps }
  services      = @{ critical = $criticalServices }
  raw           = $raw
}

# Fix processor field - use CPU name instead
try {
  $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
  if ($cpu) { $report.system.processor = $cpu.Name.Trim() }
} catch {}

$json = $report | ConvertTo-Json -Depth 12 -Compress:$false
$json | Out-File -FilePath $OutputPath -Encoding utf8

Write-Host ""
Write-Host "ReproDesk report saved to:" -ForegroundColor Green
Write-Host "  $OutputPath" -ForegroundColor Cyan
Write-Host ""
Write-Host "Upload this file at your ReproDesk dashboard." -ForegroundColor Gray
Write-Host ""
