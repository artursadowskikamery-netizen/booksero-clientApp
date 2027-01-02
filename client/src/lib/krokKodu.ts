// Krok „wpisz kod z SMS-a" przeżywa przeładowanie strony. Klientka wychodzi z aplikacji do Wiadomości, telefon w tym czasie
// zamyka kartę albo ikonkę, a po powrocie pole na kod znikało: trzeba było prosić o następny SMS i zgadywać, który kod jest
// właściwy. Trzymamy numer i czas, NIGDY kod; po 10 minutach (tyle żyje kod) krok przestaje istnieć.
import { czytaj, usun, zapisz } from "./pamiec";

const KEY = "booktago_krok_kodu";
export const WAZNOSC_KODU_MS = 10 * 60 * 1000;
/** Zapas na starszy panel, który nie podaje czasu do kolejnego kodu. */
export const ODSTEP_KODU_SEK = 60;

/** `gdzie`: "numer" = ekran startowy, inaczej id lokalizacji. `aktywny`: klientka jest w tym kroku (a nie wyszła z niego sama). */
export type KrokKodu = { gdzie: string; phone: string; wyslano: number; ponowOd: number; aktywny: boolean };

export function wczytajKrok(teraz = Date.now()): KrokKodu | null {
  try {
    const k = JSON.parse(czytaj(KEY) || "null") as KrokKodu | null;
    if (!k || typeof k.phone !== "string" || typeof k.gdzie !== "string" || typeof k.wyslano !== "number") return null;
    if (teraz - k.wyslano > WAZNOSC_KODU_MS || k.wyslano > teraz + 60_000) {
      usun(KEY);
      return null;
    }
    return k;
  } catch {
    return null;
  }
}

/** `wyslano`: gdy krok wraca po przeładowaniu, zostaje czas PIERWSZEGO wysłania — od niego liczy się ważność kodu. */
export function zapiszKrok(gdzie: string, phone: string, retryAfter: number, teraz = Date.now(), wyslano = teraz): void {
  zapisz(KEY, JSON.stringify({ gdzie, phone, wyslano, ponowOd: teraz + retryAfter * 1000, aktywny: true } satisfies KrokKodu));
}

export function opuscKrok(): void {
  const k = wczytajKrok();
  if (k) zapisz(KEY, JSON.stringify({ ...k, aktywny: false }));
}

export const usunKrok = () => usun(KEY);

export function sekundDoPonowienia(k: KrokKodu, teraz = Date.now()): number {
  return Math.max(0, Math.ceil((k.ponowOd - teraz) / 1000));
}

export function odstep(retryAfter: unknown): number {
  return typeof retryAfter === "number" && retryAfter > 0 ? Math.ceil(retryAfter) : ODSTEP_KODU_SEK;
}
