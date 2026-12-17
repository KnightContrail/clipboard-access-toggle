# Enterprise deployment

Clipboard Access Toggle reads Firefox's `3rdparty` enterprise policy, so IT can install it on every machine, pre-trust sites, and lock what users can change. Settings set this way show as **Managed** in the add-on, and users can't remove them.

- **Add-on ID:** `clipboard-access-toggle@knightcontrail.github.io`
- **Install URL:** `https://addons.mozilla.org/firefox/downloads/latest/clipboard-access-toggle/latest.xpi`

## Settings

| Setting | Type | Default | What it does |
|---|---|---|---|
| `trustedSites` | list of sites | none | Sites that can read the clipboard without the paste prompt. `*.example.com` covers example.com and every site under it. |
| `allowUserSites` | true/false | true | `false` means only policy sites work, and the add-on hides adding and importing. |
| `allowPause` | true/false | true | `false` hides pausing, so policy sites always work. |

Sites are host names only, such as `remote.example.com` or `*.example.com`, with no `https://` and no path.

Pick **one** of the methods below for each machine. Firefox reads policy when it starts, so restart Firefox after any change.

## Group Policy (Active Directory)

1. Install Mozilla's Firefox templates if you haven't: https://github.com/mozilla/policy-templates/releases. This template goes under their **Mozilla** category.
2. Copy these files to your PolicyDefinitions folder (the central store, or `C:\Windows\PolicyDefinitions` for local testing):
   - `policies/windows/ClipboardAccessToggle.admx` → `PolicyDefinitions\`
   - `policies/windows/en-US/ClipboardAccessToggle.adml` → `PolicyDefinitions\en-US\`
3. In the Group Policy editor, go to **Computer Configuration → Administrative Templates → Mozilla → Clipboard Access Toggle**:
   - **Trusted sites:** one site per line.
   - **Let users trust their own sites:** Enabled or Disabled.
   - **Let users pause clipboard access:** Enabled or Disabled.
4. To install the add-on, use Mozilla's own **Mozilla → Firefox → Extensions → Extension Management** policy with this JSON (on one line):
   ```json
   {"clipboard-access-toggle@knightcontrail.github.io":{"installation_mode":"force_installed","install_url":"https://addons.mozilla.org/firefox/downloads/latest/clipboard-access-toggle/latest.xpi"}}
   ```
   If you already use Extension Management for other add-ons, add this entry to your existing JSON rather than replacing it.

The same settings work under **User Configuration** if you'd rather target users.

## Microsoft Intune

1. **Devices → Configuration → Import ADMX.** Import Mozilla's `mozilla.admx`/`mozilla.adml` first, then `firefox.admx`/`firefox.adml`, then `ClipboardAccessToggle.admx` with `ClipboardAccessToggle.adml`. Intune needs the Mozilla category before it accepts this template.
2. **Create profile → Windows 10 and later → Templates → Imported Administrative templates.** Set the three Clipboard Access Toggle settings, and set Firefox's Extension Management with the JSON above.
3. Assign the profile to your device groups.

## Datto RMM (or any RMM that runs PowerShell)

`deploy/datto/Deploy-ClipboardAccessToggle.ps1` writes the registry policy, runs as SYSTEM, and can be reused across clients with site variables.

1. In Datto RMM, create a component: **Category:** Applications, **Script:** PowerShell, then paste the script.
2. Add these variables:

   | Variable | Type | Example |
   |---|---|---|
   | `TrustedSites` | String | `*.clientdomain.com, remote.example.com` |
   | `AllowUserSites` | Boolean | `true` |
   | `AllowPause` | Boolean | `true` |
   | `ForceInstall` | Boolean | `true` |
   | `Action` | Selection: Install, Remove | `Install` |

3. Run it as a quick job or a scheduled job. Each client can get its own trusted sites through site-level variables.

What the script does:
- It replaces the trusted-site list each run, so the list always matches what you set.
- It skips force-installing, with a warning, if the machine already sets Firefox's `ExtensionSettings` as a single JSON value. Firefox ignores that JSON once a per-add-on registry key exists, which would silently drop the other add-ons it manages. In that case, add this add-on to your existing JSON.
- `Action = Remove` deletes everything the script set.

It can also run by itself:
```powershell
.\Deploy-ClipboardAccessToggle.ps1 -TrustedSites "*.clientdomain.com, remote.example.com" -AllowUserSites false
.\Deploy-ClipboardAccessToggle.ps1 -Action Remove
```

## Registry (scripts, other tools)

All settings live under `HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Mozilla\Firefox` (or `HKEY_CURRENT_USER` for one user):

| Key | Value | Type | Data |
|---|---|---|---|
| `3rdparty\Extensions\clipboard-access-toggle@knightcontrail.github.io` | `allowUserSites` | REG_DWORD | `1` or `0` |
| same | `allowPause` | REG_DWORD | `1` or `0` |
| `...\clipboard-access-toggle@knightcontrail.github.io\trustedSites` | `1`, `2`, `3`… | REG_SZ | one site each |
| `ExtensionSettings\clipboard-access-toggle@knightcontrail.github.io` | `installation_mode` | REG_SZ | `force_installed` |
| same | `install_url` | REG_SZ | the install URL |

`examples/clipboard-access-toggle.reg` is a ready-to-edit example.

## policies.json (Windows, macOS, Linux)

Edit `examples/policies.json` and place it at:
- **Windows:** `C:\Program Files\Mozilla Firefox\distribution\policies.json` (create the distribution folder if it isn't there)
- **macOS:** `/Applications/Firefox.app/Contents/Resources/distribution/policies.json`
- **Linux:** `/etc/firefox/policies/policies.json` (Linux only supports this method)

A machine has only one policies.json, so merge these sections into an existing one rather than replacing it. On Windows, don't mix policies.json with Group Policy or registry policy on the same machine, because Firefox may not combine them.

## macOS configuration profiles (Jamf, Intune, Kandji, and others)

`examples/clipboard-access-toggle.plist` has the keys for the `org.mozilla.firefox` preference domain. Merge them into your existing Firefox profile.

## Checking it worked

1. Restart Firefox, then open `about:policies`. You should see `3rdparty` and, if you used it, `ExtensionSettings`.
2. Open the add-on's settings (`about:addons` → Clipboard Access Toggle → Options). A blue bar says your organization manages it, and policy sites show as **Managed**.

## Security note

Always include this add-on's entry in your policy, even with no trusted sites. Firefox currently lets ordinary user software supply settings for an add-on when the admin's policy doesn't include an entry for it ([Mozilla bug 2074635](https://bugzilla.mozilla.org/show_bug.cgi?id=2074635)). Without an entry, such software could add "managed" trusted sites without the user ever seeing the warning.
