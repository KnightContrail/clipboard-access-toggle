// Applies the Appearance setting: "auto" follows Firefox's light/dark theme,
// "light" or "dark" overrides it. Loaded in <head> so the page doesn't flash.
(() => {
  const apply = t => {
    if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
  };
  let cached = "auto";
  try { cached = localStorage.getItem("theme") || "auto"; } catch {}
  apply(cached);
  browser.storage.local.get("theme").then(({ theme = "auto" }) => {
    apply(theme);
    try { localStorage.setItem("theme", theme); } catch {}
  });
  browser.storage.onChanged.addListener((c, area) => {
    if (area === "local" && c.theme) {
      const t = c.theme.newValue || "auto";
      apply(t);
      try { localStorage.setItem("theme", t); } catch {}
    }
  });
})();
