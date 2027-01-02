// Co otworzyć, gdy aplikacja startuje pod adresem „/" (tak otwiera ją ikonka i sklep). Dotąd ZAWSZE ekran startowy z pytaniem
// o nazwę salonu albo numer: zalogowana klientka wpisywała numer i dostawała drugi SMS, choć sesja w telefonie była ważna.
import type { KrokKodu } from "./krokKodu";

export type CelStartu = { kind: "kod"; phone: string } | { kind: "przejdz"; path: string } | null;

export function celStartu(d: { krok: KrokKodu | null; sesja: boolean; ostatniSalon: string | null }): CelStartu {
  // Przerwane wpisywanie kodu ma pierwszeństwo: SMS właśnie przyszedł.
  if (d.krok?.aktywny) return d.krok.gdzie === "numer" ? { kind: "kod", phone: d.krok.phone } : { kind: "przejdz", path: `/salon/${d.krok.gdzie}/login` };
  if (d.sesja && d.ostatniSalon) return { kind: "przejdz", path: `/salon/${d.ostatniSalon}` };
  return null;
}

// Tylko przy starcie aplikacji: kto sam wraca na ekran startowy (strzałka, „Dodaj salon"), ma go zobaczyć.
let start = typeof window !== "undefined" && window.location.pathname === "/" && !window.location.search;
export function pierwszyStart(): boolean {
  const p = start;
  start = false;
  return p;
}
