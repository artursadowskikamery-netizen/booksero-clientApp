// Publikacja 207 (PLAN 1518 w repo panelu): ADRES IP KLIENTKI DLA PANELU.
//
// Aplikacja woła panel ze SWOJEGO serwera, więc bez tego każde żądanie trafia do panelu z adresu serwera aplikacji,
// a limity „na adres” w panelu (`find-ip`, `find-verify-ip`, rezerwacje…) są jednym kubłem dla wszystkich klientek.
// Panel (od publikacji 163, `server/ip-klienta.ts` w repo booksero) przyjmuje adres klientki z nagłówka
// `x-booktago-klientka-ip` WYŁĄCZNIE razem z `x-booktago-bff-klucz` = wspólny sekret `BFF_IP_SEKRET`.
//
// Adres klientki liczymy tak samo jak panel po publikacji 200a: hosting (Google) dopisuje adres frontowy ZAWSZE tuż za
// adresem osoby, więc adres klientki = adres tuż PRZED adresem frontowym, szukany od prawej w łańcuchu, w którym przed
// nim stoją wyłącznie: gniazdo (sieć wewnętrzna), JEDEN przeskok hostingu i zakresy pośredników. Kopia adresu frontowego
// podana przez klienta stoi dalej w lewo i nic nie daje. Pierwszego elementu `X-Forwarded-For` NIGDY nie czytamy wprost
// (podaje go sam klient).
//
// WŁĄCZA niesekretna zmienna `ADRES_FRONTOWY_PROXY` (adresy po przecinku; wartość z pomiaru na /api/diag/moj-adres).
// Bez niej, bez wzorca w łańcuchu albo bez sekretu (≥ 32 znaki) — nagłówków nie wysyłamy, czyli zachowanie jak dotąd.
import { AsyncLocalStorage } from "async_hooks";
import { isIP } from "net";
import proxyaddr from "proxy-addr"; // zależność Expressa (pakowana do dist przez esbuild); typy: server/proxy-addr.d.ts
import type { IncomingMessage } from "http";

export const NAGLOWEK_IP_KLIENTKI = "x-booktago-klientka-ip";
export const NAGLOWEK_KLUCZA_BFF = "x-booktago-bff-klucz";
export const MIN_DLUGOSC_SEKRETU_BFF = 32;

type Env = Record<string, string | undefined>;

/** Zakresy pośredników — te same co w panelu (`ZAUFANE_SIECI_DOMYSLNE`) + niesekretna `ZAUFANE_SIECI_PROXY`. */
export const ZAUFANE_SIECI_DOMYSLNE = ["loopback", "linklocal", "uniquelocal", "100.64.0.0/10", "35.191.0.0/16", "130.211.0.0/22"] as const;

const bezPrefiksu = (a: string): string => (a.startsWith("::ffff:") ? a.slice(7) : a);

export function zaufaneSieciProxy(env: Env = process.env): string[] {
  const dodatkowe = String(env.ZAUFANE_SIECI_PROXY || "").split(",").map((x) => x.trim()).filter(Boolean)
    .filter((x) => { try { proxyaddr.compile([x]); return true; } catch { return false; } });
  return [...ZAUFANE_SIECI_DOMYSLNE, ...dodatkowe];
}

/** Adresy frontowe z `ADRES_FRONTOWY_PROXY` (po przecinku; nie-adresy pominięte). Pusta lista = tryb wyłączony. */
export function adresyFrontowe(env: Env = process.env): string[] {
  return String(env.ADRES_FRONTOWY_PROXY || "").split(",").map((x) => bezPrefiksu(x.trim())).filter((x) => isIP(x) > 0);
}

function sprawdzaczZakresow(env: Env): (adres: string) => boolean {
  const sprawdz = proxyaddr.compile(zaufaneSieciProxy(env));
  return (adres: string) => {
    const a = bezPrefiksu(adres);
    return isIP(a) > 0 && sprawdz(a, 0);
  };
}

type ZadanieZNaglowkami = Pick<IncomingMessage, "headers"> & { socket?: { remoteAddress?: string | null } | null };

/** Łańcuch jak `forwarded(req)` w panelu: [gniazdo, …`X-Forwarded-For` od prawej]. */
export function lancuchAdresow(req: ZadanieZNaglowkami): string[] {
  const h = req.headers?.["x-forwarded-for"];
  const surowy = Array.isArray(h) ? h.join(",") : String(h ?? "");
  const lista = surowy.split(",").map((x) => x.trim()).filter(Boolean).reverse();
  return [String(req.socket?.remoteAddress ?? ""), ...lista];
}

export type RolaAdresu = "gniazdo" | "przeskok hostingu" | "pośrednik (zakres zaufany)" | "adres frontowy" | "klient"
  | "podany przez klienta (pomijany)" | "poza wzorcem";
export type AnalizaLancucha = { frontowy: string | null; klient: string | null; role: RolaAdresu[] };

/**
 * Ten sam algorytm co `analizaLancucha` w panelu (`server/ip-klienta.ts`, publikacja 200a). `frontowe` = lista
 * z `ADRES_FRONTOWY_PROXY`; `null` = WYKRYWANIE (strona pomiaru przed włączeniem: adresem frontowym jest pierwszy
 * adres od 2. pozycji spoza zakresów pośredników). Brak wzorca = klient null.
 */
export function analizaLancucha(
  lancuch: readonly string[],
  frontowe: readonly string[] | null,
  wZakresach: (adres: string) => boolean,
): AnalizaLancucha {
  const a = lancuch.map(bezPrefiksu);
  const role: RolaAdresu[] = a.map(() => "poza wzorcem");
  const brak = { frontowy: null, klient: null, role };
  if (!a.length) return brak;
  role[0] = "gniazdo";
  if (!wZakresach(a[0])) return brak; // bez pośrednika przed aplikacją cały nagłówek pisze klient
  for (let i = 1; i < a.length; i++) {
    const frontowy = frontowe ? frontowe.includes(a[i]) : i >= 2 && !wZakresach(a[i]);
    if (frontowy) {
      role[i] = "adres frontowy";
      if (i + 1 >= a.length) return { frontowy: a[i], klient: null, role };
      role[i + 1] = "klient";
      for (let j = i + 2; j < a.length; j++) role[j] = "podany przez klienta (pomijany)";
      return { frontowy: a[i], klient: a[i + 1], role };
    }
    if (wZakresach(a[i])) { role[i] = "pośrednik (zakres zaufany)"; continue; }
    if (i === 1) { role[i] = "przeskok hostingu"; continue; }
    return brak;
  }
  return brak;
}

/** Adres klientki albo null (tryb wyłączony, brak wzorca, adres nieczytelny). */
export function adresKlientki(req: ZadanieZNaglowkami, env: Env = process.env): string | null {
  const frontowe = adresyFrontowe(env);
  if (!frontowe.length) return null;
  const { klient } = analizaLancucha(lancuchAdresow(req), frontowe, sprawdzaczZakresow(env));
  return klient && isIP(klient) > 0 ? klient : null;
}

/** Sekret po obcięciu spacji (wklejona spacja / nowa linia nie wyłącza funkcji po cichu); za krótki = brak. */
export function sekretBff(env: Env = process.env): string | null {
  const s = String(env.BFF_IP_SEKRET ?? "").trim();
  return s.length >= MIN_DLUGOSC_SEKRETU_BFF ? s : null;
}

/** Nagłówki dla panelu — oba albo żaden. */
export function naglowkiAdresuKlientki(adres: string | null | undefined, env: Env = process.env): Record<string, string> {
  const sekret = sekretBff(env);
  if (!sekret || !adres || isIP(adres) === 0) return {};
  return { [NAGLOWEK_IP_KLIENTKI]: adres, [NAGLOWEK_KLUCZA_BFF]: sekret };
}

// Kontekst żądania: adres liczony raz, na wejściu, i czytany przez `bookseroFetch` (server/booksero.ts) przy KAŻDYM
// wywołaniu panelu — bez przekazywania `req` przez dziesiątki tras.
const kontekst = new AsyncLocalStorage<{ adres: string | null }>();

export function srodekAdresuKlientki(env: Env = process.env) {
  return (req: ZadanieZNaglowkami, _res: unknown, next: () => void): void => {
    let adres: string | null = null;
    try { adres = adresKlientki(req, env); } catch { adres = null; }
    kontekst.run({ adres }, next);
  };
}

/** Nagłówki z kontekstu bieżącego żądania; poza żądaniem (start serwera itp.) — żadne. */
export function naglowkiZKontekstu(env: Env = process.env): Record<string, string> {
  return naglowkiAdresuKlientki(kontekst.getStore()?.adres ?? null, env);
}

/** Do testów: uruchom funkcję w kontekście z podanym adresem. */
export function wKontekscie<T>(adres: string | null, fn: () => T): T {
  return kontekst.run({ adres }, fn);
}

/** Strona pomiaru (/api/diag/moj-adres): tylko adresy z żądania osoby, która ją otwiera; sekret wyłącznie jako tak/nie. */
export function raportAdresu(req: ZadanieZNaglowkami, env: Env = process.env) {
  const frontowe = adresyFrontowe(env);
  const wZakresach = sprawdzaczZakresow(env);
  const lancuch = lancuchAdresow(req).map(bezPrefiksu);
  const wykrycie = analizaLancucha(lancuch, null, wZakresach);
  const ustawione = frontowe.length ? analizaLancucha(lancuch, frontowe, wZakresach) : null;
  const analiza = ustawione ?? wykrycie;
  const adres = ustawione?.klient && isIP(ustawione.klient) > 0 ? ustawione.klient : null;
  const sekret = sekretBff(env) !== null;
  return {
    tryb: frontowe.length ? "włączony" : "wyłączony (brak ADRES_FRONTOWY_PROXY)",
    adresyFrontoweUstawione: frontowe,
    sekretUstawiony: sekret,
    lancuch: lancuch.map((adresWLancuchu, i) => ({ adres: adresWLancuchu, rola: analiza.role[i] })),
    wykrytyAdresFrontowy: wykrycie.frontowy,
    adresKlientki: adres ?? wykrycie.klient,
    adresWysylanyDoPanelu: sekret && adres ? adres : null,
  };
}
