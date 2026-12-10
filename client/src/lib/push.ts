// Web Push + sygnał instalacji (PWA). Klucz publiczny VAPID pobieramy z API
// (zero sekretów w aplikacji); treść i język powiadomień ogarnia serwer.
import { api, ApiError } from "./api";
import { getAuthTenant, getToken } from "./auth";

export type PushPlatform = "android" | "ios" | "web";
export type PushState = "unsupported" | "ios-install" | "denied" | "default" | "subscribed";

export function platform(): PushPlatform {
  const ua = navigator.userAgent || "";
  if (/PWAShell/i.test(ua)) return "ios";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "web";
}

// Adresy w sklepach — aplikacja jest opublikowana w obu (2026-09).
export const APP_STORE_URL = "https://apps.apple.com/app/booksero/id6811678561";
export const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.booksero.app";

// iPadOS 13+ podaje się w User-Agent za Macintosha — poznajemy go po dotyku.
// Osobno od platform(), żeby nie ruszać raportowania platformy dla push.
export function isAppleMobile(): boolean {
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
}

// Aplikacja uruchomiona z powłoki sklepowej: iOS (WKWebView — sufiks w UA
// i ciasteczko ustawiane przez powłokę) albo Android TWA (referrer
// android-app://). Tam zachęta do instalacji nie ma sensu.
// Uwaga: powłoka iOS NIE zgłasza się jako standalone, więc sam isStandalone()
// by jej nie wyłapał.
export function isStoreApp(): boolean {
  try {
    if (/PWAShell/i.test(navigator.userAgent || "")) return true;
    if (/app-platform=\s*iOS/i.test(decodeURIComponent(document.cookie || ""))) return true;
    if ((document.referrer || "").startsWith("android-app://")) return true;
  } catch {
    /* brak dostępu do cookie/referrer — traktujemy jak zwykłą przeglądarkę */
  }
  return false;
}

// PWA uruchomiona z ekranu głównego (standalone).
export function isStandalone(): boolean {
  try {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

// Zgoda przeglądarki BEZ odwołania do globalnego `Notification`, którego
// w powłoce iOS (WKWebView) nie ma — odczyt `Notification.permission` rzucał
// tam wyjątek przy rysowaniu i aplikacja zostawała z czarnym ekranem
// (1.1.3 z TestFlight, 2026-12-10). W powłoce z FCM zgodę zna tylko powłoka
// (pytanie asynchroniczne) — tu „default”, bo baner pojawia się wyłącznie
// po zgłoszeniu potrzeby zgody (autoRejoinPush przy stanie „default”).
export function permissionNow(): NotificationPermission {
  try {
    return typeof Notification !== "undefined" ? Notification.permission : "default";
  } catch {
    return "default";
  }
}

export function pushSupported(): boolean {
  if (nativeFcm()) return true;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

// ── iPhone: powłoka iOS z App Store (1.1.3+) — push przez Firebase (FCM) ────
// W WKWebView nie ma Web Push, więc zgodę, token i wyświetlanie załatwia natywna
// powłoka (ios/src/Booksero/PushNotifications.swift), a strona tylko zgłasza
// token panelowi (publikacja 210, kontrakt §3.2: transport "fcm", platforma
// "ios"). Powłoka 1.1.3+ wstrzykuje `window.booktagoShell.fcm` dopiero wtedy,
// gdy Firebase jest skonfigurowany — starsza powłoka (1.1.2) go nie ma i ma
// zostać bez pushy (i bez podpowiedzi „dodaj do ekranu głównego”).
type NativeWindow = Window & {
  booktagoShell?: { fcm?: boolean; version?: string };
  __booktagoFcmToken?: string;
  webkit?: { messageHandlers?: Record<string, { postMessage: (body: unknown) => void }> };
};

function nativeFcm(): boolean {
  try {
    const w = window as NativeWindow;
    return !!w.booktagoShell?.fcm && !!w.webkit?.messageHandlers?.["push-permission-request"];
  } catch {
    return false;
  }
}

// Powłoka iOS z App Store, także starsza (bez FCM).
function isIosShell(): boolean {
  try {
    if (/PWAShell/i.test(navigator.userAgent || "")) return true;
    return /app-platform=\s*iOS/i.test(decodeURIComponent(document.cookie || ""));
  } catch {
    return false;
  }
}

function postNative(name: string): void {
  (window as NativeWindow).webkit?.messageHandlers?.[name]?.postMessage("");
}

// Pytanie do powłoki → odpowiedź przychodzi zdarzeniem `name` na window.
function nativeAsk<T>(name: string, timeoutMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: T | null) => {
      if (done) return;
      done = true;
      window.removeEventListener(name, onEvent);
      resolve(v);
    };
    const onEvent = (e: Event) => finish((e as CustomEvent<T>).detail ?? null);
    window.addEventListener(name, onEvent);
    setTimeout(() => finish(null), timeoutMs);
    postNative(name);
  });
}

async function nativePermission(): Promise<NotificationPermission> {
  const st = await nativeAsk<string>("push-permission-state", 3000);
  if (st === "authorized" || st === "provisional" || st === "ephemeral") return "granted";
  if (st === "denied") return "denied";
  return "default";
}

// Token FCM: najpierw ten, który powłoka już podała (window.__booktagoFcmToken),
// potem pytanie. Tuż po zgodzie token przychodzi po chwili (rejestracja w APNs).
async function nativeToken(timeoutMs = 15000): Promise<string | null> {
  const cached = (window as NativeWindow).__booktagoFcmToken;
  if (typeof cached === "string" && cached) return cached;
  const tok = await nativeAsk<string>("push-token", timeoutMs);
  return typeof tok === "string" && tok ? tok : null;
}

// Firebase odświeża token sam (przy starcie, po reinstalacji, po wymianie) —
// nowy token zgłaszamy panelowi, jeśli klientka jest zalogowana.
let lastSentFcm: string | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("push-token", (e) => {
    const tok = (e as CustomEvent<string>).detail;
    if (!nativeFcm() || typeof tok !== "string" || !tok || tok === lastSentFcm || !getToken()) return;
    void autoRejoinPush();
  });
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// Stan do UI (Profil / zachęta po rezerwacji).
// iOS bez instalacji na ekranie głównym nie wspiera Web Push (iOS >= 16.4
// tylko w trybie standalone) — wtedy pokazujemy podpowiedź, nie prośbę o zgodę.
export async function getPushState(): Promise<PushState> {
  if (nativeFcm()) {
    const perm = await nativePermission();
    if (perm === "denied") return "denied";
    if (perm === "granted" && (window as NativeWindow).__booktagoFcmToken) return "subscribed";
    return "default";
  }
  // Starsza powłoka iOS (bez FCM): pushy nie będzie, a „dodaj do ekranu
  // głównego” w aplikacji ze sklepu nie ma sensu.
  if (isIosShell()) return "unsupported";
  if (!pushSupported()) return platform() === "ios" ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "granted") {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) return "subscribed";
    } catch {
      /* brak SW — potraktuj jak default */
    }
  }
  return "default";
}

// Subskrypcja + rejestracja urządzenia w panelu Booktago. Wymaga zgody (granted).
// Idempotentne (upsert po endpoint) — bezpieczne przy każdym starcie aplikacji.
export async function ensurePushSubscribed(): Promise<"ok" | "disabled" | "unsupported"> {
  if (nativeFcm()) {
    const tok = await nativeToken();
    if (!tok) return "unsupported";
    await api.pushSubscribe({ transport: "fcm", endpoint: tok, platform: "ios" });
    lastSentFcm = tok;
    return "ok";
  }
  if (!pushSupported()) return "unsupported";
  let key: string;
  try {
    key = (await api.pushVapidKey()).key;
  } catch (e) {
    // 404 = push wyłączony na serwerze — nie pokazujemy niczego.
    if (e instanceof ApiError && e.status === 404) return "disabled";
    throw e;
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key) as BufferSource,
    });
  }
  const j = sub.toJSON() as { keys?: { p256dh?: string; auth?: string } };
  await api.pushSubscribe({
    transport: "webpush",
    endpoint: sub.endpoint,
    keys: { p256dh: j.keys?.p256dh || "", auth: j.keys?.auth || "" },
    platform: platform(),
  });
  return "ok";
}

// Świadome włączenie przez klienta (klik w przycisk) — prośba o zgodę + subskrypcja.
// Subscribe ustawia po stronie backendu preferencję KONTA na „włączone".
// Odmowa zgody systemowej: zapisujemy intencję konta (/enable) — inne
// urządzenia klienta i tak mają się dorejestrować (R2 SPEC per-konto).
export async function enablePush(): Promise<"ok" | "denied" | "disabled" | "unsupported"> {
  if (!pushSupported()) return "unsupported";
  // iPhone: systemowe okno zgody pokazuje powłoka; czekamy na decyzję klientki.
  const perm = nativeFcm()
    ? ((await nativeAsk<string>("push-permission-request", 120000)) === "granted" ? "granted" : "denied")
    : await Notification.requestPermission();
  if (perm !== "granted") {
    await api.pushEnable().catch(() => {});
    return "denied";
  }
  return ensurePushSubscribed();
}

// Świadome WYŁĄCZENIE przez klienta (suwak w Profilu) — wyłącza CAŁE KONTO:
// backend gasi wszystkie odbiorniki i blokuje wysyłkę; lokalnie kasujemy
// subskrypcję tego urządzenia (R3).
export async function disablePush(): Promise<void> {
  await api.pushDisable().catch(() => {});
  // iPhone: token FCM zostaje w telefonie — panel już go unieważnił.
  if (nativeFcm() || !pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    await sub?.unsubscribe();
  } catch {
    /* lokalna subskrypcja i tak jest już nieważna po stronie serwera */
  }
}

// Czy TO urządzenie ma aktywną lokalną subskrypcję.
export async function deviceSubscribed(): Promise<boolean> {
  if (nativeFcm()) return (await nativePermission()) === "granted" && !!(window as NativeWindow).__booktagoFcmToken;
  if (!pushSupported() || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    return !!(await reg.pushManager.getSubscription());
  } catch {
    return false;
  }
}

// PONOWNA ZGODA NA NOWYM ADRESIE (krok 2 Booktago). Zgoda przeglądarki na
// powiadomienia i subskrypcja push są przypięte do ORIGINU. Klientka, która
// włączyła powiadomienia na app.booksero.com, na booktago.app ma zgodę
// „default” i brak subskrypcji, choć jej KONTO dalej ma „włączone”. Wtedy
// autoRejoinPush zwraca "needs-permission", a na nowym hoście dodatkowo
// zapala baner „Włącz powiadomienia ponownie” (components/PushReprompt.tsx).
// Prośbę o zgodę wolno wywołać tylko z kliknięcia, dlatego baner, nie
// automat. Na app.booksero.com nic się nie zmienia (brak banera).
// Unieważnienie starych tokenów tej samej klientki to sprawa panelu (decyzja
// 10b) — aplikacja wysyła subskrypcję tym samym wywołaniem co dotąd.
const HOSTY_PONOWNEJ_ZGODY = new Set(["booktago.app"]);
export const PUSH_REPROMPT_EVENT = "bs-push-reprompt";
let repromptPending = false;

export function hostPonownejZgody(): boolean {
  try {
    return HOSTY_PONOWNEJ_ZGODY.has(window.location.hostname);
  } catch {
    return false;
  }
}

// Czy od startu aplikacji padło już „needs-permission” na nowym hoście
// (baner mógł się zamontować po zdarzeniu).
export function repromptRequested(): boolean {
  return repromptPending;
}

function zglosPotrzebeZgody(): void {
  if (!hostPonownejZgody()) return;
  repromptPending = true;
  try {
    window.dispatchEvent(new Event(PUSH_REPROMPT_EVENT));
  } catch {
    /* brak window — nic do pokazania */
  }
}

// R4: po zalogowaniu/starcie — konto ma „włączone" i jest zgoda systemowa →
// ZAWSZE odśwież rejestrację urządzenia na serwerze (upsert po endpointcie).
// Celowo bez sprawdzania lokalnej subskrypcji: telefon potrafi trzymać żywą
// subskrypcję lokalnie, gdy serwer already skasował rejestracje (np. po
// wyłączeniu konta) — lokalna prawda ≠ serwerowa, rozstrzyga serwer.
export async function autoRejoinPush(): Promise<"joined" | "needs-permission" | "idle"> {
  try {
    if (!pushSupported()) return "idle";
    const st = await api.pushStatus();
    if (!st.enabled) return "idle";
    const perm = nativeFcm() ? await nativePermission() : Notification.permission;
    if (perm === "granted") {
      await ensurePushSubscribed();
      return "joined";
    }
    if (perm === "default") {
      zglosPotrzebeZgody();
      return "needs-permission";
    }
    return "idle";
  } catch {
    return "idle"; // brak sieci/starego backendu — nie przeszkadzamy
  }
}

// Przy wylogowaniu: wyrejestruj urządzenie na serwerze (jeszcze z tokenem!)
// i skasuj lokalną subskrypcję.
export async function disablePushOnLogout(): Promise<void> {
  try {
    if (nativeFcm()) {
      const tok = (window as NativeWindow).__booktagoFcmToken;
      if (tok) await api.pushUnsubscribe(tok).catch(() => {});
      lastSentFcm = null;
      return;
    }
    if (!pushSupported()) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await api.pushUnsubscribe(sub.endpoint).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  } catch {
    /* wylogowanie ma się udać niezależnie od push */
  }
}

// Plakietka na IKONIE aplikacji (Badging API) — liczba nieprzeczytanych na
// kafelku na ekranie telefonu. Wspierane: iOS 16.4+ (zainstalowana PWA),
// Chrome desktop; na Androidzie kropkę na ikonie daje samo powiadomienie
// systemowe (launcher), a to wywołanie jest bezpiecznie ignorowane.
export async function setAppBadgeCount(count: number): Promise<void> {
  try {
    const n = navigator as Navigator & {
      setAppBadge?: (c?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0) await n.setAppBadge?.(count);
    else await n.clearAppBadge?.();
  } catch {
    /* brak wsparcia — trudno */
  }
}

// Sygnał instalacji — RAZ NA FIRMĘ na tym urządzeniu (tryb standalone).
// Od 2026-09-05 to zdarzenie ma wagę biznesową: panel na jego podstawie
// stempluje kartotekę „ma aplikację" i WYŁĄCZA klientkę z automatu „link do
// aplikacji SMS-em" (płatnego z puli lokalizacji). Dlatego:
//  - klucz per firma, nie per urządzenie: klientka z kartotekami w dwóch
//    firmach ma dostać stempel w OBU (inaczej druga firma słałaby jej SMS
//    z linkiem do aplikacji, którą już ma);
//  - wysyłamy nie tylko przy starcie, ale i zaraz po każdym logowaniu
//    (instalacja przed logowaniem czekałaby do następnego uruchomienia);
//  - `token` pozwala wysłać w imieniu sesji innej firmy niż aktywna.
// Endpoint jest idempotentny — powtórka nic nie psuje.
const INSTALL_KEY = "booksero_install_sent";
export async function sendInstallSignalOnce(tenantId?: string | null, token?: string | null): Promise<void> {
  try {
    if (!isStandalone()) return;
    const firma = tenantId || getAuthTenant() || "default";
    const key = `${INSTALL_KEY}:${firma}`;
    if (localStorage.getItem(key)) return;
    await api.appEvent("install", platform(), token ?? null);
    localStorage.setItem(key, "1");
  } catch {
    /* spróbujemy przy następnym starcie */
  }
}
