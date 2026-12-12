// Paint the saved palette before the body or external scripts load.
// The app shell still owns the toggle, storage writes and control state.
try {
  if (localStorage.getItem("rxflow-night-mode") === "true") {
    document.documentElement.dataset.theme = "night";
  }
} catch {
  // The paper palette needs no storage.
}
