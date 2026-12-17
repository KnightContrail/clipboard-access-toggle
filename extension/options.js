const $ = id => document.getElementById(id);
const filterEl = $("filter"), enabledEl = $("enabled");
let pending = [];

function show(view) {
  $("mainView").hidden = view !== "main";
  $("siteDialog").hidden = view !== "site";
  if (view === "site") $("siteYes").focus();
}
function showError(id, text) { $(id).textContent = text; $(id).hidden = !text; }
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

async function render() {
  const st = await Sites.get();
  const entries = Sites.effective(st);
  const managedCount = st.policy.trustedSites.length;
  const userCount = entries.length - managedCount;

  const notes = [];
  if (st.policy.managed) notes.push(`Your organization manages this add-on${managedCount ? ` and trusts ${plural(managedCount, "site")} for you` : ""}.`);
  if (!st.policy.allowUserSites) notes.push("Adding your own sites is turned off.");
  if (!st.policy.allowPause) notes.push("Pausing is turned off.");
  $("policyNote").textContent = notes.join(" ");
  $("policyBar").hidden = !notes.length;

  $("addForm").hidden = !st.policy.allowUserSites;
  $("importBtn").hidden = !st.policy.allowUserSites;
  $("removeAll").disabled = !userCount;
  $("exportBtn").disabled = !entries.length;
  $("accessSection").hidden = !st.policy.allowPause;
  enabledEl.checked = !st.paused;
  $("count").textContent = plural(entries.length, "site");

  renderActivity(st, entries);

  Sites.renderList($("list"), entries, {
    filter: filterEl.value,
    activity: st.activity,
    showActivity: true,
    onRemove: async p => {
      const undo = await Sites.remove(p);
      render();
      Toast.show(`${p} was removed`, async () => { await undo(); render(); });
    }
  });
}

// Activity list: one row per site that has read the clipboard, newest first.
function activityRows(st, entries) {
  return Object.entries(st.activity)
    .map(([host, a]) => ({ host, last: a.last || 0, count: a.count || 0, trusted: !!Sites.matchFor(host, entries) }))
    .sort((x, y) => y.last - x.last);
}

function renderActivity(st, entries) {
  const rows = activityRows(st, entries);
  $("activityCount").textContent = rows.length;
  $("activityFilterWrap").hidden = rows.length <= 5;
  $("exportActivity").disabled = !rows.length;
  $("clearActivity").disabled = !rows.length;
  const f = $("activityFilter").value.trim().toLowerCase();
  const shown = f ? rows.filter(r => r.host.includes(f)) : rows;
  const box = $("activityList");
  box.textContent = "";
  if (!shown.length) {
    const p = document.createElement("p");
    p.className = "sub empty";
    p.textContent = rows.length ? "No sites match your search" : "No clipboard reads yet";
    box.appendChild(p);
    return;
  }
  const ul = document.createElement("ul");
  ul.className = "sites";
  for (const r of shown) {
    const li = document.createElement("li");
    const info = document.createElement("div");
    info.className = "info";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = r.host;
    info.appendChild(name);
    if (!r.trusted) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = "No longer trusted";
      info.appendChild(tag);
    }
    const sub = document.createElement("div");
    sub.className = "sub";
    sub.textContent = `${r.count} read${r.count === 1 ? "" : "s"}`;
    info.appendChild(sub);
    const when = document.createElement("span");
    when.className = "sub when";
    when.textContent = Sites.ago(r.last);
    when.title = Sites.dateTime(r.last);
    li.append(info, when);
    ul.appendChild(li);
  }
  box.appendChild(ul);
}

// Export activity as a CSV file that opens in Excel or any spreadsheet app.
$("exportActivity").addEventListener("click", async () => {
  const st = await Sites.get();
  const rows = activityRows(st, Sites.effective(st));
  if (!rows.length) return;
  const esc = v => /[",\r\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
  const lines = [["Site", "Last read", "Reads", "Trusted now"].join(",")]
    .concat(rows.map(r => [r.host, Sites.dateTime(r.last), r.count, r.trusted ? "Yes" : "No"].map(esc).join(",")));
  const url = URL.createObjectURL(new Blob([lines.join("\r\n") + "\r\n"], { type: "text/csv" }));
  const d = new Date();
  const a = document.createElement("a");
  a.href = url;
  a.download = `clipboard-activity-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}-${d.getFullYear()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  Toast.show(`Exported activity for ${plural(rows.length, "site")}`);
});
$("activityFilter").addEventListener("input", render);

// Trusting lets sites read the clipboard right away, so it's confirmed first.
async function confirmTrust(patterns, skipped) {
  const st = await Sites.get();
  pending = patterns;
  $("risk").hidden = st.riskAccepted;
  const one = patterns.length === 1;
  $("dlgTitle").textContent = one ? `Trust ${patterns[0]}?` : `Trust ${plural(patterns.length, "site")}?`;
  $("dlgText").textContent = (one
      ? "It will be able to read anything you copy without asking. You can remove it at any time."
      : "They will be able to read anything you copy without asking. You can remove them at any time.") +
    (skipped ? ` ${plural(skipped, "line")} ${skipped === 1 ? "was" : "were"} skipped because ${skipped === 1 ? "it wasn’t a valid site or was" : "they weren’t valid sites or were"} already trusted.` : "");
  const ul = $("dlgList");
  ul.textContent = "";
  ul.hidden = one;
  if (!one) for (const p of patterns) { const li = document.createElement("li"); li.textContent = p; ul.appendChild(li); }
  $("siteYes").textContent = one ? "Trust Site" : `Trust ${plural(patterns.length, "Site")}`;
  show("site");
}

$("addForm").addEventListener("submit", async e => {
  e.preventDefault();
  const p = Sites.parsePattern($("addInput").value);
  if (!p) return showError("addError", "Enter a site like remote.example.com, *.example.com, or a full https:// address");
  const st = await Sites.get();
  if (Sites.effective(st).some(x => x.pattern === p)) return showError("addError", `${p} is already trusted`);
  showError("addError", "");
  confirmTrust([p], 0);
});

$("siteYes").addEventListener("click", async () => {
  const added = pending;
  const undo = await Sites.add(added);
  $("addInput").value = "";
  pending = [];
  await render();
  show("main");
  Toast.show(added.length === 1 ? `${added[0]} is now trusted` : `${plural(added.length, "site")} are now trusted`,
    async () => { await undo(); render(); });
});
$("siteNo").addEventListener("click", () => { pending = []; show("main"); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("siteDialog").hidden) { e.preventDefault(); pending = []; show("main"); } });

// Export: JSON with the user's own sites (organization sites included for reference).
$("exportBtn").addEventListener("click", async () => {
  const st = await Sites.get();
  const data = {
    app: "Clipboard Access Toggle",
    format: 1,
    exported: new Date().toISOString(),
    sites: st.sites,
    managedSites: st.policy.trustedSites
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const d = new Date();
  const a = document.createElement("a");
  a.href = url;
  a.download = `clipboard-trusted-sites-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}-${d.getFullYear()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  Toast.show(`Exported ${plural(st.sites.length + st.policy.trustedSites.length, "site")}`);
});

// Import: this add-on's JSON export, a JSON array, or a text file with one site per line.
$("importBtn").addEventListener("click", () => { showError("importError", ""); $("importFile").click(); });
$("importFile").addEventListener("change", async () => {
  const file = $("importFile").files[0];
  $("importFile").value = "";
  if (!file) return;
  if (file.size > 1024 * 1024) return showError("importError", "That file is too large to be a site list");
  const text = await file.text();
  let raw;
  try {
    const j = JSON.parse(text);
    raw = Array.isArray(j) ? j : [...(j.sites || []), ...(j.managedSites || [])];
  } catch {
    raw = text.split(/[\r\n,]+/);
  }
  raw = raw.filter(x => typeof x === "string" && x.trim() && !x.trim().startsWith("#"));
  const st = await Sites.get();
  const existing = new Set(Sites.effective(st).map(e => e.pattern));
  const valid = [...new Set(raw.map(Sites.parsePattern).filter(Boolean))].filter(p => !existing.has(p));
  const skipped = raw.length - valid.length;
  if (!valid.length) return showError("importError", raw.length ? "No new sites found. They were already trusted or weren’t valid sites" : "No sites found in that file");
  confirmTrust(valid, skipped);
});

// Remove All happens right away, with Undo.
$("removeAll").addEventListener("click", async () => {
  const st = await Sites.get();
  const before = st.sites;
  const removed = before.filter(s => !st.policy.trustedSites.includes(s)).length;
  await browser.storage.local.set({ sites: [] });
  render();
  Toast.show(`${plural(removed, "site")} removed`, async () => {
    const cur = (await Sites.get()).sites;
    await browser.storage.local.set({ sites: [...new Set([...before, ...cur])] });
    render();
  });
});

$("clearActivity").addEventListener("click", async () => {
  const { activity } = await Sites.get();
  await browser.storage.local.set({ activity: {} });
  render();
  Toast.show("Activity cleared", async () => {
    const cur = (await Sites.get()).activity;
    await browser.storage.local.set({ activity: Object.assign({}, activity, cur) });
    render();
  });
});

// Appearance
async function renderTheme() {
  const { theme = "auto" } = await browser.storage.local.get("theme");
  const r = document.querySelector(`input[name=theme][value="${theme}"]`) || document.querySelector('input[name=theme][value="auto"]');
  r.checked = true;
}
document.querySelectorAll("input[name=theme]").forEach(r =>
  r.addEventListener("change", () => {
    if (r.value === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = r.value;
    browser.storage.local.set({ theme: r.value });
  }));
renderTheme();

enabledEl.addEventListener("change", () => browser.storage.local.set({ paused: !enabledEl.checked }));
filterEl.addEventListener("input", render);
browser.storage.onChanged.addListener(render);

render().then(() => show("main"));
