const $ = id => document.getElementById(id);
const filterEl = $("filter"), pausedEl = $("paused");
let pending = [];

function show(view) {
  $("mainView").hidden = view !== "main";
  $("siteDialog").hidden = view !== "site";
  $("clearDialog").hidden = view !== "clear";
}
function showError(id, text) { $(id).textContent = text; $(id).hidden = !text; }

async function render() {
  const st = await Sites.get();
  const entries = Sites.effective(st);
  const managedCount = st.policy.trustedSites.length;
  const userCount = entries.length - managedCount;

  const notes = [];
  if (st.policy.managed) notes.push(`Your organization manages this add-on${managedCount ? ` and trusts ${managedCount} site${managedCount === 1 ? "" : "s"} for you` : ""}.`);
  if (!st.policy.allowUserSites) notes.push("Adding your own sites is turned off.");
  if (!st.policy.allowPause) notes.push("Pausing is turned off.");
  $("policyNote").textContent = notes.join(" ");
  $("policyNote").hidden = !notes.length;

  $("addForm").hidden = !st.policy.allowUserSites;
  $("importBtn").hidden = !st.policy.allowUserSites;
  $("removeAll").disabled = !userCount;
  $("exportBtn").disabled = !entries.length;
  $("pauseSection").hidden = !st.policy.allowPause;
  pausedEl.checked = st.paused;
  $("count").textContent = entries.length === 1 ? "1 site" : `${entries.length} sites`;

  Sites.renderList($("list"), entries, {
    filter: filterEl.value,
    activity: st.activity,
    showActivity: true,
    onRemove: async p => { await Sites.remove(p); render(); }
  });
}

// Shows the Yes/No dialog for one or more new patterns.
async function confirmTrust(patterns, skipped) {
  const st = await Sites.get();
  pending = patterns;
  $("risk").hidden = st.riskAccepted;
  const one = patterns.length === 1;
  $("dlgTitle").textContent = one ? "Trust this site?" : `Trust ${patterns.length} sites?`;
  $("dlgText").textContent = one
    ? `Allow ${patterns[0]} to read your clipboard without asking?`
    : `Allow these ${patterns.length} sites to read your clipboard without asking?` +
      (skipped ? ` ${skipped} line${skipped === 1 ? " was" : "s were"} skipped because they weren't valid sites or were already trusted.` : "");
  const ul = $("dlgList");
  ul.textContent = "";
  ul.hidden = one;
  if (!one) for (const p of patterns) { const li = document.createElement("li"); li.textContent = p; ul.appendChild(li); }
  $("siteYes").textContent = one ? "Yes, trust it" : "Yes, trust them";
  show("site");
}

$("addForm").addEventListener("submit", async e => {
  e.preventDefault();
  const p = Sites.parsePattern($("addInput").value);
  if (!p) return showError("addError", "Enter a site like remote.example.com, *.example.com, or a full https:// address.");
  const st = await Sites.get();
  if (Sites.effective(st).some(x => x.pattern === p)) return showError("addError", `${p} is already trusted.`);
  showError("addError", "");
  confirmTrust([p], 0);
});

$("siteYes").addEventListener("click", async () => {
  await Sites.add(pending);
  $("addInput").value = "";
  pending = [];
  await render();
  show("main");
});
$("siteNo").addEventListener("click", () => { pending = []; show("main"); });

// Export: JSON with the user's own sites (organization sites are included for reference).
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
});

// Import: this add-on's JSON export, a JSON array, or a text file with one site per line.
$("importBtn").addEventListener("click", () => { showError("importError", ""); $("importFile").click(); });
$("importFile").addEventListener("change", async () => {
  const file = $("importFile").files[0];
  $("importFile").value = "";
  if (!file) return;
  if (file.size > 1024 * 1024) return showError("importError", "That file is too large to be a site list.");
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
  if (!valid.length) return showError("importError", raw.length ? "No new sites found. They were either already trusted or not valid sites." : "No sites found in that file.");
  confirmTrust(valid, skipped);
});

$("removeAll").addEventListener("click", async () => {
  const st = await Sites.get();
  $("clearCount").textContent = st.sites.filter(s => !st.policy.trustedSites.includes(s)).length;
  show("clear");
});
$("clearYes").addEventListener("click", async () => {
  await browser.storage.local.set({ sites: [] });
  await render();
  show("main");
});
$("clearNo").addEventListener("click", () => show("main"));

$("clearActivity").addEventListener("click", async () => {
  await browser.storage.local.set({ activity: {} });
  render();
});

pausedEl.addEventListener("change", () => browser.storage.local.set({ paused: pausedEl.checked }));
filterEl.addEventListener("input", render);
browser.storage.onChanged.addListener(render);

render().then(() => show("main"));
