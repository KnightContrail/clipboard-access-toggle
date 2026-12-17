# Clipboard Access Toggle

A Firefox add-on that lets **only the sites you trust**, such as a web remote desktop, read your clipboard without Firefox's paste prompt. Every other site keeps Firefox's normal protection.

Web remote tools (Datto Web Remote, Guacamole, web RDP gateways and similar) need clipboard access so you can paste into the remote machine. Firefox asks you to confirm every read. The common workaround, turning on `dom.events.testing.asyncClipboard` in `about:config`, removes that check for **every** website. This add-on does it per site instead.

## Features

- **Per-site trust:** trust or remove the current site with one switch in the toolbar popup.
- **Wildcards:** `*.example.com` covers a domain and all of its subdomains.
- **Activity:** see when each site last read your clipboard and how often (time and count only, never what was copied), and export it as a CSV file.
- **Import and export:** move your trusted-site list between computers or share it with your team.
- **Searchable lists** in the popup and on the settings page, built for long lists.
- **Safeguards:** a risk warning before you trust your first site, and a confirmation before any site is trusted.
- **Undo:** removing sites and clearing activity happen right away, with an Undo button (or Ctrl+Z).
- **Pause All Sites:** turn everything off at once without losing your list.
- **"ON" badge** on the toolbar icon when the current site has access.
- **Light and dark:** follows Firefox’s light or dark theme, or pick Light or Dark in Settings.
- **Enterprise policy support:** IT can pre-trust sites and lock settings with `policies.json` (see below).

## Privacy

- No data is collected, and the manifest declares `data_collection_permissions: none`.
- No servers, analytics or network requests.
- The trusted-site list, settings and activity are stored only in Firefox on your computer. Nothing is recorded from private windows.
- Clipboard text goes straight from Firefox to the trusted page that asked for it. The add-on never stores, logs or sends it.

## Permissions

| Permission | Why |
|---|---|
| Access your data for all websites (`<all_urls>`) | Be ready on any site you might trust, and see which site you're on for the popup and badge. Does nothing on sites you haven't trusted. |
| Get data from the clipboard (`clipboardRead`) | Let trusted sites read what you copy. This is the add-on's only job. |
| Storage (`storage`) | Save your trusted-site list and settings on your computer. |

## Install

- **From Firefox Add-ons:** *(link coming once published)*
- **For testing:** go to `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → pick `extension/manifest.json`. A temporary add-on is removed when Firefox restarts.

## Enterprise deployment (IT and MSPs)

Install the add-on on every machine, pre-trust your remote tools' sites, and lock what users can change. Policy sites show as **Managed** and users can't remove them.

| Method | Files |
|---|---|
| Group Policy and Intune | [`policies/windows/`](policies/windows) (ADMX and ADML templates) |
| Datto RMM or other PowerShell tools | [`deploy/datto/Deploy-ClipboardAccessToggle.ps1`](deploy/datto/Deploy-ClipboardAccessToggle.ps1) |
| Registry | [`examples/clipboard-access-toggle.reg`](examples/clipboard-access-toggle.reg) |
| policies.json (Windows, macOS, Linux) | [`examples/policies.json`](examples/policies.json) |
| macOS configuration profiles | [`examples/clipboard-access-toggle.plist`](examples/clipboard-access-toggle.plist) |

The settings are `trustedSites` (a list of sites, wildcards allowed), `allowUserSites` (true/false) and `allowPause` (true/false). See **[docs/enterprise-deployment.md](docs/enterprise-deployment.md)** for step-by-step instructions for each method.

## Build

There are no dependencies and no build step. The `extension/` folder is the add-on.

```sh
npx web-ext lint -s extension          # Mozilla's validator
npx web-ext run -s extension           # launch Firefox with it loaded
npx web-ext build -s extension -a dist # make the zip to upload
```

The add-on ID is `clipboard-access-toggle@knightcontrail.github.io`. It must never change, and any `policies.json` must use the same ID. If you fork this project to publish your own version, give it a different ID.

## Be careful

A site you trust can silently read whatever you copy, including passwords and one-time codes, while it's open. Only trust sites you control or fully trust.

## License

[GNU Affero General Public License v3.0](LICENSE)

The interface follows the [elementary OS Human Interface Guidelines](https://docs.elementary.io/hig). The add-on icon and the interface icons in `extension/icons/ui/` are from the [elementary OS icons project](https://github.com/elementary/icons), licensed under the [GNU General Public License v3.0](https://github.com/elementary/icons/blob/master/COPYING) (a copy is in `extension/icons/COPYING-elementary`). The icon files keep that license. The rest of this project is AGPL-3.0, and section 13 of both licenses allows combining the two.
