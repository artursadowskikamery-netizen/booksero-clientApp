// Pamięć przeglądarki z zapasem (PLAN 1860 panelu). Safari z „Blokuj wszystkie pliki cookie", Chrome z zablokowanymi
// danymi stron i część okien wewnątrz innych aplikacji rzucają wyjątek przy każdym użyciu localStorage. Dotąd połykaliśmy
// go po cichu: kod z SMS-a był poprawny, serwer wpuszczał, a aplikacja natychmiast zapominała logowanie i na następnym
// ekranie prosiła o kolejny kod. Teraz wartość zostaje w pamięci karty: logowanie działa do jej zamknięcia, a ekran mówi
// wprost, że dłużej nie będzie (components/PamiecUwaga).
const zapas = new Map<string, string>();

export function czytaj(klucz: string): string | null {
  if (zapas.has(klucz)) return zapas.get(klucz)!;
  try {
    return localStorage.getItem(klucz);
  } catch {
    return null;
  }
}

export function zapisz(klucz: string, wartosc: string): void {
  try {
    localStorage.setItem(klucz, wartosc);
    zapas.delete(klucz);
  } catch {
    zapas.set(klucz, wartosc); // zablokowana albo pełna pamięć
  }
}

export function usun(klucz: string): void {
  zapas.delete(klucz);
  try {
    localStorage.removeItem(klucz);
  } catch {
    /* zablokowana pamięć — zapas wyczyszczony wyżej */
  }
}

/** Czy to, co zapiszemy, przetrwa zamknięcie karty. Wynik liczymy raz: pytanie pada przy rysowaniu ekranu. */
let trwala: boolean | null = null;
export function pamiecTrwala(): boolean {
  if (trwala !== null) return trwala;
  try {
    localStorage.setItem("booktago_proba", "1");
    trwala = localStorage.getItem("booktago_proba") === "1";
    localStorage.removeItem("booktago_proba");
  } catch {
    trwala = false;
  }
  return trwala;
}
