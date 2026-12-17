# Clipboard Access Toggle: Firefox Add-ons listing and publishing guide

Version 2.4.1. Mozilla's linter (web-ext lint) reports 0 errors and 0 warnings.

## Store listing (copy into addons.mozilla.org)

The description box keeps line breaks and doesn't render Markdown, so the text below is plain on purpose. Paste it as-is.

**Name**
Clipboard Access Toggle

**Summary** (AMO limit is 250 characters; this is 182)
Paste into web remote desktops in Firefox without the paste prompt, only on sites you trust. Wildcards, IT policy deployment, import/export. No data collected, nothing sent anywhere.

**Description**

Web-based remote desktops and similar tools need to read your clipboard so you can paste into them. Firefox asks you to confirm every read. The usual workaround (turning on dom.events.testing.asyncClipboard in about:config) removes that check for every website you visit.

Clipboard Access Toggle is a safer option. Only the sites you choose can read your clipboard without the prompt. Every other site keeps Firefox's normal protection.

FEATURES
- Trust or remove the current site with one switch in the toolbar popup
- Wildcards: trust *.example.com once to cover a domain and all its subdomains
- See when each trusted site last read your clipboard (time and count only, never what was copied, kept on your computer)
- Import and export your trusted-site list to move it between computers or share it with your team
- Searchable trusted-site list in the popup and on the settings page, built for long lists
- A clear risk warning before you trust your first site, and a Yes/No check before any site is trusted
- "Pause all sites" switch to turn everything off at once without losing your list
- An "ON" badge on the toolbar icon when the current site has access

FOR IT TEAMS AND MSPs
Deploy it to every machine with Firefox enterprise policies (policies.json). You can pre-trust your remote tools' sites, and choose whether users may add their own sites or pause access. Sites set by policy show as "Managed" and can't be removed by users.

PRIVACY: NOTHING LEAVES YOUR COMPUTER
- No data is collected. Mozilla shows this on this page and in Firefox's add-on manager.
- No servers, no analytics, no network requests of any kind.
- Your trusted-site list, settings and read activity are stored only in Firefox on your computer. Nothing is recorded from private windows.
- Your clipboard goes straight from Firefox to the trusted page that asked for it. The add-on never stores, logs or sends it.
- It's open source (AGPL-3.0) and the code isn't minified, so anyone can read exactly what it does: https://github.com/KnightContrail/clipboard-access-toggle

WHY DOES IT ASK FOR THESE PERMISSIONS?
Firefox describes permissions in broad terms, so here's what each one is actually used for:
- Access your data for all websites: the add-on has to be ready on any site you might choose to trust, and it needs to see which site you're on for the popup and the "ON" badge. On sites you haven't trusted, it does nothing.
- Get data from the clipboard: this lets the sites you trust read what you copy. It's the add-on's only job.

PLEASE BE CAREFUL
A site you trust can silently read whatever you copy, including passwords and one-time codes, while it's open. Only trust sites you control or fully trust, such as your own remote desktop tool, and use "Pause all sites" when you don't need it.

**Categories:** Privacy & Security
**Tags:** clipboard, remote desktop, paste, privacy
**Support email:** a work or support address you're happy to make public
**Support site / homepage:** https://github.com/KnightContrail/clipboard-access-toggle
**License:** GNU Affero General Public License v3.0 (AGPL-3.0)
**Privacy policy:** leave blank. It's only required when an add-on collects data, and this one declares none. The listing already covers privacy.

**Notes to reviewer** (paste into "Notes to Reviewer")

No remote code, no network requests, no analytics, no minified or bundled code. The uploaded files are the source. The manifest declares data_collection_permissions: none.
- Permissions are clipboardRead, storage and <all_urls> only. <all_urls> also gives tab URLs for the popup and per-tab badge, so the tabs permission isn't requested.
- <all_urls> content script (document_start, all frames): on each page it checks whether the hostname is on the user's trusted list in storage.local. Each frame checks its own hostname, so an untrusted cross-origin iframe inside a trusted page stays untrusted. It wraps navigator.clipboard.readText/read, and on sites that aren't trusted (or while paused) the wrappers call the page's original functions, so behavior is unchanged.
- exportFunction / wrappedJSObject: on trusted sites only, the page's navigator.clipboard.readText() and read() (text only) are answered through the extension's clipboardRead permission, so Firefox's paste prompt is skipped. This is the add-on's only function.
- Consent: users must accept a risk notice before trusting their first site, and confirm Yes/No before trusting each site. Removing sites and pausing take effect immediately.
- storage.managed: reads optional enterprise policy settings (trustedSites, allowUserSites, allowPause) from the 3rdparty policy, so IT can pre-trust sites.
- Activity: on trusted sites, the content script tells the background page that a read happened. Only the hostname, a timestamp and a count are kept in storage.local, shown in the settings page, and clearable by the user. Nothing is recorded from private-browsing tabs. Clipboard contents are never stored, logged or sent anywhere.
- Import/export: reads a user-chosen local file (JSON or one site per line), and imported sites still need the user's Yes/No. Export downloads a local JSON file.

How to test (no remote desktop account needed):
1. Open any https page, for example https://example.com, then copy some text.
2. In the browser console on that page, run: navigator.clipboard.readText().then(console.log). Firefox shows its normal Paste prompt.
3. Click the toolbar button, turn on "Trust this site", and accept the warning and the Yes/No. Reload the page.
4. Run the same command. The copied text is logged with no prompt, and the settings page shows "Last read just now".
5. Turn on "Pause all sites" (or remove the site), reload, and run it again. Firefox's normal prompt is back.

## Before you upload

1. **Change the add-on ID.** In manifest.json, replace clipboard-access-toggle@example.local with an ID of your own, such as clipboard-access-toggle@yourdomain.com. It can never change after the first upload.
2. **Icon license:** the icon is from the elementary OS icons project (https://github.com/elementary/icons), under GPL-3.0. That works with this project's AGPL-3.0 license, and the README credits it.
3. **Test it in Firefox** at about:debugging#/runtime/this-firefox → **Load Temporary Add-on…** → pick manifest.json. Check these:
   - Trust your remote desktop site, reload it, and paste.
   - Open the settings page from about:addons → Clipboard Access Toggle → Options.
   - Check that a site you haven't trusted still shows Firefox's normal paste prompt.
   - Trust a wildcard like *.yourdomain.com and check that a subdomain works.
   - Export the list, remove a site, and import the file back.
4. **Optional lint check:** run npx web-ext lint -s extension from the repo. Version 2.4.1 passes clean.
5. **Zip it** so manifest.json is at the top level of the zip, not inside a folder. From the repo, run: npx web-ext build -s extension -a dist (the zip lands in dist/).
6. **Bump the version** in manifest.json (for example 2.4.1 → 2.4.2) every time you upload a new version.

## Publishing on addons.mozilla.org

1. Go to https://addons.mozilla.org/developers/ and sign in or create a Firefox account.
2. Click **Submit a New Add-on**. Accept the developer agreement the first time.
3. Pick where it will be distributed:
   - **On this site:** it's publicly listed on AMO after review.
   - **On your own:** it's signed but not listed. You get an .xpi to install yourself or share (for example, to push it to client machines with Firefox enterprise policies). Use this if it's only for you or your team.
4. Upload the zip. When asked which platforms it supports, tick Firefox. Tick Firefox for Android only if you've tested it there.
5. Wait for the automatic validation, then continue.
6. When asked if you use code generators, minifiers or bundlers, answer **No**.
7. For a listed add-on, fill in the details using the text above: name, summary, description, categories, support email and license. Then add the reviewer notes.
8. Upload screenshots. They help the "average user" trust it. Good ones are:
   - the popup on a trusted site
   - the settings page, showing wildcards, "Managed" sites and last-read times
   - the settings page's Privacy and permissions section
   - the "Before you trust a site" warning
9. Submit. Unlisted add-ons are usually signed within minutes. Listed add-ons go through human review, which can take from a few days to a few weeks. Because this add-on reads the clipboard on any site, expect a closer review and possibly reviewer questions.

**Updating later:** Developer Hub → My Add-ons → the add-on → **Upload New Version**, using a zip with a higher version number.

**Command-line alternative for unlisted signing:** create API keys at Developer Hub → Tools → Manage API Keys, then run:
npx web-ext sign --channel=unlisted --api-key=YOUR_KEY --api-secret=YOUR_SECRET

## Deploying with Firefox enterprise policies (IT and MSPs)

The example file examples/policies.json does two things:
- **ExtensionSettings** force-installs the add-on from AMO. Replace YOUR-ADDON-SLUG with the name in your listing's web address. For an unlisted add-on, point install_url at a place you host the signed .xpi.
- **3rdparty → Extensions** sends settings to the add-on.

The add-on ID in both places must match the ID in manifest.json exactly.

The settings the add-on reads:

| Setting | Type | Default | What it does |
|---|---|---|---|
| trustedSites | list of sites | none | Always trusted, shown as "Managed", can't be removed by the user. Wildcards like *.example.com work. |
| allowUserSites | true/false | true | false = users can only use the managed sites, and can't add or import their own. |
| allowPause | true/false | true | false = hides "Pause all sites", so managed sites always work. |

Where policies.json goes:
- **Windows:** C:\Program Files\Mozilla Firefox\distribution\policies.json. Create the distribution folder if it isn't there. With Datto RMM, a component that copies this file works well.
- **macOS:** /Applications/Firefox.app/Contents/Resources/distribution/policies.json
- **Linux:** /etc/firefox/policies/policies.json

Notes:
- A machine has only one policies.json. If it already has one, merge these sections into it rather than replacing it.
- Firefox reads policies when it starts, so restart Firefox after changing it.
- To check that it loaded, open about:policies in Firefox. Then open the add-on's settings, which should say your organization manages it.

## Mozilla add-on policy check (version 2.4.1)

Checked against https://extensionworkshop.com/documentation/publish/add-on-policies/

- **No surprises:** every feature serves the one stated purpose and is described in the listing. Clipboard access needs explicit opt-in for each site.
- **Content and trademarks:** the name doesn't use "Firefox". If you rename it to include Firefox, the policy wants the form "<Name> for Firefox".
- **Submission:** the code isn't minified or obfuscated, there are no build steps or third-party libraries, and the reviewer notes include test steps.
- **Minimal permissions:** only clipboardRead, storage and <all_urls>. The redundant tabs permission was removed in 2.4.1.
- **No remote code:** none loaded. No eval, no innerHTML, and page security headers (CSP) aren't changed.
- **Data collection:** nothing is transmitted, and the manifest says so with data_collection_permissions: none.
- **Private browsing:** no activity is recorded from private windows. Extensions only run there if the user allows it.
- **Leaking data to websites:** clipboard text only reaches sites the user explicitly trusted after a warning. That's the add-on's stated purpose and is opted into per site. Untrusted sites and untrusted iframes get Firefox's normal behavior.
- **Performance:** the content script is small, and activity saves are batched (at most one write every 3 seconds).
- **Monetization:** none.
