// Toast with Undo, per the elementary HIG: act right away, then offer Undo.
const Toast = (() => {
  let timer = null, undoFn = null;
  const el = () => document.getElementById("toast");
  function hide() {
    clearTimeout(timer);
    el().hidden = true;
    undoFn = null;
  }
  function show(text, onUndo) {
    clearTimeout(timer);
    document.getElementById("toastText").textContent = text;
    undoFn = onUndo || null;
    document.getElementById("toastUndo").hidden = !onUndo;
    el().hidden = false;
    timer = setTimeout(hide, 6000);
  }
  async function undo() {
    const fn = undoFn;
    hide();
    if (fn) await fn();
  }
  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("toastUndo").addEventListener("click", undo);
    document.getElementById("toastClose").addEventListener("click", hide);
  });
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && undoFn &&
        !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
      e.preventDefault();
      undo();
    }
  });
  return { show, hide };
})();
