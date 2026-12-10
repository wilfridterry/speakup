// Minimal typings for the parts of Telegram.WebApp we use.
type Haptic = {
  impactOccurred(style: "light" | "medium" | "heavy" | "rigid" | "soft"): void;
  notificationOccurred(type: "error" | "success" | "warning"): void;
  selectionChanged(): void;
};

type TgButton = {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
};

type WebApp = {
  initData: string;
  ready(): void;
  expand(): void;
  colorScheme: "light" | "dark";
  HapticFeedback: Haptic;
  BackButton: TgButton;
  showConfirm(message: string, cb: (ok: boolean) => void): void;
  showAlert(message: string, cb?: () => void): void;
  disableVerticalSwipes?: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (event: string, cb: () => void) => void;
};

declare global {
  interface Window {
    Telegram?: { WebApp: WebApp };
  }
}

export const tg: WebApp | undefined = window.Telegram?.WebApp;

export function haptic(kind: "light" | "success" | "error" | "select" = "light") {
  const h = tg?.HapticFeedback;
  if (!h) return;
  try {
    if (kind === "success" || kind === "error") h.notificationOccurred(kind);
    else if (kind === "select") h.selectionChanged();
    else h.impactOccurred("light");
  } catch {
    /* not inside Telegram */
  }
}

export function confirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (tg?.initData) tg.showConfirm(message, resolve);
    else resolve(window.confirm(message));
  });
}

export function showError(e: unknown) {
  const message = `😕 ${e instanceof Error ? e.message : String(e)}`;
  haptic("error");
  if (tg?.initData) tg.showAlert(message);
  else window.alert(message);
}

/** Wraps a button action: shows failures to the user instead of swallowing them. */
export async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (e) {
    showError(e);
    return false;
  }
}

export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  tg.disableVerticalSwipes?.();
}
