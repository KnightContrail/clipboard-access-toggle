// Shared by background, popup and settings page.
const Sites = {
  DEFAULT_POLICY: { trustedSites: [], allowUserSites: true, allowPause: true },

  async get() {
    const s = await browser.storage.local.get(["paused", "sites", "riskAccepted", "policy", "activity"]);
    const policy = Object.assign({}, Sites.DEFAULT_POLICY, s.policy || {});
    return {
      paused: !!s.paused && policy.allowPause,
      sites: s.sites || [],
      riskAccepted: !!s.riskAccepted,
      policy,
      activity: s.activity || {}
    };
  },

  // All patterns currently in effect: organization's first, then the user's own.
  effective(st) {
    const managed = st.policy.trustedSites || [];
    const user = st.policy.allowUserSites ? st.sites.filter(s => !managed.includes(s)) : [];
    return [...managed.map(p => ({ pattern: p, managed: true })), ...user.map(p => ({ pattern: p, managed: false }))];
  },

  // "*.example.com" matches example.com and every subdomain; otherwise exact host.
  matches(host, pattern) {
    if (!host || !pattern) return false;
    if (pattern.startsWith("*.")) {
      const base = pattern.slice(2);
      return host === base || host.endsWith("." + base);
    }
    return host === pattern;
  },

  // First entry (exact match preferred) that covers this host, or null.
  matchFor(host, entries) {
    return entries.find(e => e.pattern === host) || entries.find(e => Sites.matches(host, e.pattern)) || null;
  },

  // Adds sites and returns a function that undoes it.
  async add(patterns) {
    const { sites } = await Sites.get();
    const added = [].concat(patterns).filter(p => !sites.includes(p));
    await browser.storage.local.set({ riskAccepted: true, sites: [...sites, ...added] });
    return async () => {
      const cur = (await Sites.get()).sites;
      await browser.storage.local.set({ sites: cur.filter(p => !added.includes(p)) });
    };
  },
  // Removes a site and returns a function that undoes it.
  async remove(pattern) {
    const { sites } = await Sites.get();
    await browser.storage.local.set({ sites: sites.filter(s => s !== pattern) });
    return async () => Sites.add(pattern);
  },

  // Accepts "example.com", "https://example.com/path", "*.example.com". Returns "" if invalid.
  parsePattern(input) {
    input = String(input || "").trim().toLowerCase();
    if (!input) return "";
    let wildcard = false;
    if (input.startsWith("*.")) { wildcard = true; input = input.slice(2); }
    let host = "";
    try {
      const u = new URL(input.includes("://") ? input : "https://" + input);
      if (/^https?:$/.test(u.protocol)) host = u.hostname;
    } catch { return ""; }
    const valid = host === "localhost" || /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^\[?[0-9a-f:.]+\]?$/.test(host);
    if (!valid) return "";
    if (wildcard && !host.includes(".")) return "";
    return (wildcard ? "*." : "") + host;
  },

  // Parent-domain wildcard to offer for a host, e.g. client1.remote.example.com -> *.remote.example.com.
  wildcardFor(host) {
    const parts = host.split(".");
    if (parts.length < 3 || /^[0-9.]+$/.test(host)) return "";
    const parent = parts.slice(1).join(".");
    if (/^(co|com|org|net|gov|edu|ac|ne|or)\.[a-z]{2}$/.test(parent)) return "";
    return "*." + parent;
  },

  // Latest read among hosts covered by a pattern.
  activityFor(pattern, activity) {
    let last = 0, count = 0;
    for (const [host, a] of Object.entries(activity)) {
      if (Sites.matches(host, pattern)) { last = Math.max(last, a.last || 0); count += a.count || 0; }
    }
    return { last, count };
  },

  ago(ts) {
    if (!ts) return "never";
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 60) return "just now";
    const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60); if (h < 24) return `${h} hr ago`;
    const d = new Date(ts);
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
  },

  // Full local date and time, American format: 12/16/2026 8:38 PM
  dateTime(ts) {
    const d = new Date(ts);
    const h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()} ${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
  },

  activityText({ last, count }) {
    return last ? `Last read ${Sites.ago(last)} · ${count} read${count === 1 ? "" : "s"}` : "Not read yet";
  },

  // Filterable list. opts: { filter, activity, onRemove, showActivity }
  renderList(container, entries, opts) {
    container.textContent = "";
    const f = (opts.filter || "").trim().toLowerCase();
    const sorted = [...entries].sort((a, b) =>
      (b.managed - a.managed) || a.pattern.replace(/^\*\./, "").localeCompare(b.pattern.replace(/^\*\./, ""), undefined, { numeric: true }));
    const shown = f ? sorted.filter(e => e.pattern.includes(f)) : sorted;
    if (!shown.length) {
      const p = document.createElement("p");
      p.className = "sub empty";
      p.textContent = entries.length ? "No sites match your search" : "No trusted sites yet";
      container.appendChild(p);
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "sites";
    for (const e of shown) {
      const li = document.createElement("li");
      const info = document.createElement("div");
      info.className = "info";
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = e.pattern;
      info.appendChild(name);
      if (e.managed) {
        const tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = "Managed";
        tag.title = "Set by your organization";
        info.appendChild(tag);
      }
      if (opts.showActivity) {
        const act = document.createElement("div");
        act.className = "sub";
        act.textContent = Sites.activityText(Sites.activityFor(e.pattern, opts.activity || {}));
        info.appendChild(act);
      }
      li.appendChild(info);
      if (!e.managed && opts.onRemove) {
        const rm = document.createElement("button");
        rm.className = "tool";
        rm.title = `Remove ${e.pattern}`;
        rm.setAttribute("aria-label", `Remove ${e.pattern}`);
        const icon = document.createElement("span");
        icon.className = "sym i-delete";
        rm.appendChild(icon);
        rm.addEventListener("click", () => opts.onRemove(e.pattern));
        li.appendChild(rm);
      }
      ul.appendChild(li);
    }
    container.appendChild(ul);
  }
};
