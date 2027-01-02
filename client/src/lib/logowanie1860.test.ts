import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// Atrapa przeglądarki: zwykła pamięć albo zablokowana (Safari „Blokuj wszystkie pliki cookie" rzuca przy samym odczycie pola).
const dane = new Map<string, string>();
let blokada = false;
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  get() {
    if (blokada) throw new Error("The operation is insecure.");
    return {
      getItem: (k: string) => dane.get(k) ?? null,
      setItem: (k: string, v: string) => void dane.set(k, v),
      removeItem: (k: string) => void dane.delete(k),
    };
  },
});
const auth = await import("./auth");
const krok = await import("./krokKodu");
const { celStartu } = await import("./start");
const { miejsce, oknoWAplikacji } = await import("./kontekst");

beforeEach(() => { blokada = false; auth.clearToken(); krok.usunKrok(); dane.clear(); });

test("zablokowana pamięć: logowanie działa do zamknięcia karty zamiast znikać od razu", () => {
  blokada = true;
  auth.setToken("tok-a", "firma-a", "Salon Przykładny");
  assert.equal(auth.getToken(), "tok-a");
  assert.equal(auth.isLoggedInFor("firma-a"), true);
  auth.clearToken();
  assert.equal(auth.hasAnySession(), false);
});

test("odrzucony token kończy tylko swoją sesję; druga firma zostaje", () => {
  auth.setToken("tok-a", "firma-a");
  auth.rememberSession("firma-b", "tok-b");
  assert.equal(auth.endSession("tok-a"), true);
  assert.equal(auth.isLoggedInFor("firma-a"), false);
  assert.equal(auth.isLoggedInFor("firma-b"), true);
  assert.equal(auth.endSession("tok-a"), true); // spóźniona odpowiedź na stare żądanie nie rusza nowej sesji
  assert.equal(auth.getToken(), "tok-b");
  assert.equal(auth.endSession("tok-b"), false); // nic nie zostało — wołający wyłącza powiadomienia
});

test("wylogowanie dalej kończy wszystkie sesje", () => {
  auth.setToken("tok-a", "firma-a");
  auth.rememberSession("firma-b", "tok-b");
  auth.clearToken();
  assert.equal(auth.hasAnySession(), false);
});

test("krok kodu: wraca przez 10 minut od wysłania, bez zapisanego kodu; potem znika", () => {
  const t0 = Date.now();
  krok.zapiszKrok("numer", "+48600111222", 60, t0);
  const k = krok.wczytajKrok(t0 + 20_000)!;
  assert.equal(k.phone, "+48600111222");
  assert.equal(krok.sekundDoPonowienia(k, t0 + 20_000), 40);
  assert.ok(!/kod"?:|code/.test([...dane.values()].join()));
  assert.equal(krok.wczytajKrok(t0 + krok.WAZNOSC_KODU_MS + 1), null);
});

test("odstęp: czas z panelu, a przy starszym panelu 60 sekund", () => {
  assert.deepEqual([krok.odstep(540), krok.odstep(undefined), krok.odstep(0)], [540, 60, 60]);
});

test("start aplikacji: przerwany kod → pole na kod; sesja → ostatni salon; inaczej ekran startowy", () => {
  const k = { gdzie: "numer", phone: "+48600111222", wyslano: 1, ponowOd: 2, aktywny: true };
  assert.deepEqual(celStartu({ krok: k, sesja: true, ostatniSalon: "s1" }), { kind: "kod", phone: "+48600111222" });
  assert.deepEqual(celStartu({ krok: { ...k, gdzie: "s2" }, sesja: false, ostatniSalon: null }), { kind: "przejdz", path: "/salon/s2/login" });
  assert.deepEqual(celStartu({ krok: { ...k, aktywny: false }, sesja: true, ostatniSalon: "s1" }), { kind: "przejdz", path: "/salon/s1" });
  assert.equal(celStartu({ krok: null, sesja: false, ostatniSalon: "s1" }), null);
  assert.equal(celStartu({ krok: null, sesja: true, ostatniSalon: null }), null);
});

test("miejsce otwarcia: okno w Messengerze i Instagramie rozpoznane, zwykły Safari i Chrome nie", () => {
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const chrome = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  assert.equal(oknoWAplikacji(safari), false);
  assert.equal(oknoWAplikacji(chrome), false);
  assert.equal(oknoWAplikacji(safari.replace("Version/18.1", "") + " [FBAN/MessengerForiOS;FBAV/480.0]"), true);
  assert.equal(oknoWAplikacji("Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36 Instagram 350.0"), true);
  assert.equal(miejsce({ sklep: true, ikonka: true, ua: safari }), "sklep");
  assert.equal(miejsce({ sklep: false, ikonka: true, ua: safari }), "ikonka");
});

test("teksty logowania: nowe klucze w każdym z 16 języków, inne niż angielskie", async () => {
  const { default: i18n, SUPPORTED_LANGS } = await import("./i18n");
  for (const k of ["landing.codeSentTo", "landing.codeNotArrived", "landing.viaSalon", "landing.loggedIn", "landing.backToSalon", "auth.haveCode", "auth.noMemory", "auth.inAppWindow"]) {
    const t = SUPPORTED_LANGS.map((l) => i18n.getResource(l, "translation", k));
    assert.ok(t.every((x) => typeof x === "string" && x.length > 4), k);
    assert.equal(new Set(t).size, 16, k);
  }
});
