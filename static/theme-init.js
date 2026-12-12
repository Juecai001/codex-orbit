// Run before hydration without requiring an inline-script CSP exception.
(() => {
  try {
    const mode = localStorage.getItem("codex-webui.theme-mode");
    const normalizedMode = mode === "light" || mode === "dark" ? mode : "system";
    const resolved = normalizedMode === "dark" ||
      (normalizedMode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
      ? "dark" : "light";
    document.documentElement.dataset.themeMode = normalizedMode;
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  } catch {
    // Private browsing may restrict storage; the hydrated theme runtime takes over.
  }
})();
