// Kod QR z „Zaproś klientki” w panelu (PLAN 1703 / publikacja 214, SPEC §4):
// `https://booktago.app/salon/<ID>?qr=1` i `https://booktago.app/t/<tenant>?qr=1`.
// Kod ma prowadzić do POBRANIA aplikacji, a w aplikacji — prosto do lokalizacji:
//  - w aplikacji (powłoka iOS, Android TWA, PWA z ekranu głównego) → zdejmujemy
//    `qr=1` z adresu i pokazujemy lokalizację jak dziś;
//  - przeglądarka na iPhonie/iPadzie → App Store;
//  - przeglądarka na Androidzie → Google Play;
//  - komputer → strona z dwoma przyciskami sklepów (components/QrDownload).
// Bez `qr=1` nic się nie zmienia. Moduł czysty (bez window) — testy w qrEntry.test.ts.

export type QrDecision = "none" | "app" | "appstore" | "play" | "desktop";

export interface QrEnv {
  pathname: string;
  search: string;
  inApp: boolean; // isStoreApp() || isStandalone()
  appleMobile: boolean; // isAppleMobile() — także iPadOS „Macintosh + dotyk”
  android: boolean;
}

// Tylko adresy lokalizacji i sieci — reszta aplikacji ignoruje parametr.
const SCIEZKA_QR = /^\/(salon|t)\/[^/]+\/?$/;

export function hasQrFlag(search: string): boolean {
  return new URLSearchParams(search).get("qr") === "1";
}

export function qrDecision(env: QrEnv): QrDecision {
  if (!hasQrFlag(env.search) || !SCIEZKA_QR.test(env.pathname)) return "none";
  // Kolejność ważna: powłoka iOS ma w User-Agent „iPhone”, a jest aplikacją.
  if (env.inApp) return "app";
  if (env.appleMobile) return "appstore";
  if (env.android) return "play";
  return "desktop";
}

// Ten sam adres bez `qr` (pozostałe parametry zostają, np. ?ref=).
export function withoutQr(pathname: string, search: string, hash = ""): string {
  const p = new URLSearchParams(search);
  p.delete("qr");
  const q = p.toString();
  return `${pathname}${q ? `?${q}` : ""}${hash}`;
}

// Co pokazać na stronie dla komputera: lokalizacja czy sieć.
export function qrTarget(pathname: string): { kind: "salon" | "tenant"; id: string } | null {
  const m = /^\/(salon|t)\/([^/]+)\/?$/.exec(pathname);
  if (!m) return null;
  return { kind: m[1] === "salon" ? "salon" : "tenant", id: decodeURIComponent(m[2]) };
}
