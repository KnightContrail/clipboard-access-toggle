<#
.SYNOPSIS
    Installs and configures the Clipboard Access Toggle Firefox add-on through Firefox enterprise policy.

.DESCRIPTION
    Writes machine-wide Firefox policy to the registry (HKLM\SOFTWARE\Policies\Mozilla\Firefox):
      - 3rdparty\Extensions\<add-on ID>: trusted sites and lock settings, read by the add-on
      - ExtensionSettings\<add-on ID>: force-installs the add-on (optional)
    Firefox picks the changes up the next time it starts.

    Works as a Datto RMM component (variables arrive as environment variables) or standalone.

    Datto RMM component variables (all optional):
      TrustedSites    String   Sites to trust, separated by commas, semicolons or spaces.
                               Example: *.clientdomain.com, remote.example.com
      AllowUserSites  Boolean  Let users trust their own sites. Default: true
      AllowPause      Boolean  Let users pause access. Default: true
      ForceInstall    Boolean  Force-install the add-on from Firefox Add-ons. Default: true
      Action          String   "Install" (default) or "Remove" to delete everything this script sets.

.EXAMPLE
    .\Deploy-ClipboardAccessToggle.ps1 -TrustedSites "*.clientdomain.com, remote.example.com" -AllowUserSites false

.EXAMPLE
    .\Deploy-ClipboardAccessToggle.ps1 -Action Remove

.NOTES
    Run as SYSTEM or an administrator. Project: https://github.com/KnightContrail/clipboard-access-toggle
    License: AGPL-3.0
#>
[CmdletBinding()]
param(
    [string]$TrustedSites   = $env:TrustedSites,
    [string]$AllowUserSites = $env:AllowUserSites,
    [string]$AllowPause     = $env:AllowPause,
    [string]$ForceInstall   = $env:ForceInstall,
    [string]$Action         = $env:Action
)

$ErrorActionPreference = 'Stop'

$AddonId    = 'clipboard-access-toggle@knightcontrail.github.io'
$InstallUrl = 'https://addons.mozilla.org/firefox/downloads/latest/clipboard-access-toggle/latest.xpi'
$FirefoxKey = 'HKLM:\SOFTWARE\Policies\Mozilla\Firefox'
$ConfigKey  = "$FirefoxKey\3rdparty\Extensions\$AddonId"
$SitesKey   = "$ConfigKey\trustedSites"
$ExtSetKey  = "$FirefoxKey\ExtensionSettings\$AddonId"

function ConvertTo-Bool([string]$Value, [bool]$Default) {
    if ([string]::IsNullOrWhiteSpace($Value)) { return $Default }
    switch -Regex ($Value.Trim()) {
        '^(true|1|yes|on)$'   { return $true }
        '^(false|0|no|off)$'  { return $false }
        default { throw "Expected true or false but got '$Value'." }
    }
}

function Test-SitePattern([string]$Site) {
    # Same rules as the add-on: host name, optional leading "*.", no scheme or path.
    return ($Site -match '^(\*\.)?([a-z0-9-]+\.)+[a-z0-9-]+$') -or ($Site -match '^\d{1,3}(\.\d{1,3}){3}$') -or ($Site -eq 'localhost')
}

function Remove-KeyIfPresent([string]$Path) {
    if (Test-Path -LiteralPath $Path) { Remove-Item -LiteralPath $Path -Recurse -Force }
}

try {
    if ([string]::IsNullOrWhiteSpace($Action)) { $Action = 'Install' }

    if ($Action -match '^remove$') {
        Remove-KeyIfPresent $ConfigKey
        Remove-KeyIfPresent $ExtSetKey
        Write-Output "Removed Clipboard Access Toggle policy. Restart Firefox to apply."
        exit 0
    }
    if ($Action -notmatch '^install$') { throw "Action must be Install or Remove, not '$Action'." }

    $allowUser  = ConvertTo-Bool $AllowUserSites $true
    $allowPause = ConvertTo-Bool $AllowPause $true
    $install    = ConvertTo-Bool $ForceInstall $true

    # Clean and check the site list.
    $sites = @()
    if (-not [string]::IsNullOrWhiteSpace($TrustedSites)) {
        foreach ($raw in ($TrustedSites -split '[\s,;]+')) {
            $site = $raw.Trim().ToLowerInvariant() -replace '^https?://', '' -replace '/.*$', ''
            if (-not $site) { continue }
            if (Test-SitePattern $site) { $sites += $site }
            else { Write-Warning "Skipped '$raw': not a valid site name." }
        }
        $sites = @($sites | Select-Object -Unique)
    }

    # Add-on settings.
    New-Item -Path $ConfigKey -Force | Out-Null
    New-ItemProperty -Path $ConfigKey -Name 'allowUserSites' -PropertyType DWord -Value ([int]$allowUser) -Force | Out-Null
    New-ItemProperty -Path $ConfigKey -Name 'allowPause' -PropertyType DWord -Value ([int]$allowPause) -Force | Out-Null

    # Trusted sites: replace the whole list with numbered values 1, 2, 3...
    Remove-KeyIfPresent $SitesKey
    if ($sites.Count -gt 0) {
        New-Item -Path $SitesKey -Force | Out-Null
        for ($i = 0; $i -lt $sites.Count; $i++) {
            New-ItemProperty -Path $SitesKey -Name ([string]($i + 1)) -PropertyType String -Value $sites[$i] -Force | Out-Null
        }
    }

    # Force-install, unless ExtensionSettings is already managed as a single JSON value.
    # Firefox ignores that JSON value once the ExtensionSettings subkey exists, which would
    # silently drop the other extensions it manages.
    if ($install) {
        $jsonValue = $null
        if (Test-Path -LiteralPath $FirefoxKey) {
            $jsonValue = (Get-ItemProperty -LiteralPath $FirefoxKey -Name 'ExtensionSettings' -ErrorAction SilentlyContinue).ExtensionSettings
        }
        if ($jsonValue) {
            Write-Warning ("ExtensionSettings is already set as a JSON value on this machine, so the add-on was not force-installed. " +
                "Add $AddonId to that JSON instead (installation_mode force_installed, install_url $InstallUrl).")
        } else {
            New-Item -Path $ExtSetKey -Force | Out-Null
            New-ItemProperty -Path $ExtSetKey -Name 'installation_mode' -PropertyType String -Value 'force_installed' -Force | Out-Null
            New-ItemProperty -Path $ExtSetKey -Name 'install_url' -PropertyType String -Value $InstallUrl -Force | Out-Null
        }
    } else {
        Remove-KeyIfPresent $ExtSetKey
    }

    Write-Output "Clipboard Access Toggle policy set."
    Write-Output ("  Trusted sites:    " + $(if ($sites.Count) { $sites -join ', ' } else { '(none)' }))
    Write-Output "  Users add sites:  $allowUser"
    Write-Output "  Users can pause:  $allowPause"
    Write-Output "  Force-installed:  $install"
    Write-Output "Restart Firefox to apply. Check about:policies to confirm."
    exit 0
}
catch {
    Write-Output "Failed: $($_.Exception.Message)"
    exit 1
}
