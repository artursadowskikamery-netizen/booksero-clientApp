import type { SalonMatch } from "@shared/types";

// NIEPEŁNA NAZWA SALONU → LISTA PASUJĄCYCH LOKALIZACJI (1.0.59).
//
// Decyzja właściciela z 2026-12-30 zmienia regułę z 2026-09-05 („żadnej listy
// salonów”). Klientka VIVI wpisywała samo „vivimassage” i dostawała „Nie
// znaleziono”. Teraz, gdy wpis nie jest pełną nazwą, a panel zna lokalizacje,
// których nazwa ZACZYNA SIĘ od wpisu, pokazujemy je do wyboru.
//
// Dopasowanie robi PANEL (`/api/public/app/password/search`), bo tylko on zna
// nazwy. Aplikacja pyta go dopiero, gdy panel to zgłasza
// (`entry-capabilities.passwordSearch`), więc do czasu wdrożenia panelu
// wszystko działa jak w 1.0.58.

/** Minimalna długość wpisu (po normalizacji): krótsze nie pytają panelu. */
export const MIN_DLUGOSC_WYSZUKIWANIA = 4;

// Konstruktor zamiast literału: flaga „u” w literale nie przechodzi tsc przy
// obecnym celu kompilacji.
const NIE_LITERA_NIE_CYFRA = new RegExp("[^\\p{L}\\p{N}]", "gu");

/**
 * Ta sama normalizacja co w panelu (`shared/haslo-salonu.ts`, normalizujHaslo):
 * małe litery, bez akcentów łacińskich, tylko litery i cyfry. Służy tu wyłącznie
 * do sprawdzenia minimalnej długości. Klucz liczy panel.
 */
export function normalizujWpis(tekst: string): string {
  return String(tekst ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(NIE_LITERA_NIE_CYFRA, "");
}

export function wartoSzukac(tekst: string): boolean {
  return normalizujWpis(tekst).length >= MIN_DLUGOSC_WYSZUKIWANIA;
}

export type DecyzjaWyszukiwania =
  | { kind: "none" }
  | { kind: "open"; salon: SalonMatch }
  | { kind: "pick"; salons: SalonMatch[] };

/** Co zrobić z wynikiem panelu: nic, od razu otworzyć albo pokazać listę. */
export function decyzjaWyszukiwania(salons: SalonMatch[] | null | undefined): DecyzjaWyszukiwania {
  const widziane = new Set<string>();
  const lista = (Array.isArray(salons) ? salons : []).filter((s) => {
    if (!s || !s.salonId || !s.tenantId || widziane.has(s.salonId)) return false;
    widziane.add(s.salonId);
    return true;
  });
  if (lista.length === 0) return { kind: "none" };
  if (lista.length === 1) return { kind: "open", salon: lista[0] };
  return { kind: "pick", salons: lista };
}
