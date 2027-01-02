(function () {
  const STORAGE_KEY = "rafoof_theme";
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');

  function applyTheme(dark) {
    document.body.classList.toggle("dark", dark);
    if (themeColorMeta) themeColorMeta.setAttribute("content", dark ? "#1d201a" : "#f8f6f1");
    const button = document.querySelector("#themeToggle");
    if (button) {
      button.setAttribute("aria-pressed", dark ? "true" : "false");
      button.setAttribute("aria-label", dark ? "تبديل إلى الوضع النهاري" : "تبديل إلى الوضع الليلي");
    }
  }

  let savedDark = false;
  try {
    savedDark = window.localStorage.getItem(STORAGE_KEY) === "dark";
  } catch {
    savedDark = false;
  }
  applyTheme(savedDark);

  const toggle = document.querySelector("#themeToggle");
  if (toggle) {
    toggle.addEventListener("click", () => {
      const nextDark = !document.body.classList.contains("dark");
      applyTheme(nextDark);
      try {
        window.localStorage.setItem(STORAGE_KEY, nextDark ? "dark" : "light");
      } catch {
        // Ignore storage errors in restricted browsing modes.
      }
    });
  }
})();
