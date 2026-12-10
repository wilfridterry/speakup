import { tg } from "./tg";

export type Theme = "auto" | "light" | "dark";

const KEY = "theme";
const PALETTE = { light: "#f2f3f5", dark: "#121316" }; // = --l-bg2 / --d-bg2 in styles.css

export function getTheme(): Theme {
  const t = localStorage.getItem(KEY);
  return t === "light" || t === "dark" ? t : "auto";
}

function systemDark(): boolean {
  if (tg?.initData) return tg.colorScheme === "dark";
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function applyTheme(theme: Theme = getTheme()) {
  const root = document.documentElement;
  if (theme === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
  const dark = theme === "auto" ? systemDark() : theme === "dark";
  root.style.colorScheme = dark ? "dark" : "light"; // native inputs, scrollbars

  // Telegram's own header/background around the app should match the page
  if (tg?.initData && tg.isVersionAtLeast?.("6.9")) {
    try {
      const color = theme === "auto" ? "secondary_bg_color" : PALETTE[theme];
      tg.setHeaderColor?.(color);
      tg.setBackgroundColor?.(color);
    } catch {
      /* older client */
    }
  }
}

export function setTheme(theme: Theme) {
  if (theme === "auto") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, theme);
  applyTheme(theme);
}

export function initTheme() {
  applyTheme();
  // follow Telegram / system switching between day and night while in "auto"
  tg?.onEvent?.("themeChanged", () => applyTheme());
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => applyTheme());
}
