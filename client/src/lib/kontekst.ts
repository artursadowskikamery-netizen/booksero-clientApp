// Skąd klientka otworzyła aplikację. Dwa zastosowania: uwaga na ekranie logowania (okno w Messengerze ma osobną pamięć)
// i nagłówek X-App-Kontekst, z którego panel robi jedną linię logu przy udanym logowaniu. Bez danych osoby.
export type Miejsce = "sklep" | "ikonka" | "okno-w-aplikacji" | "przegladarka";

/** Okno przeglądarki otwarte wewnątrz Facebooka, Messengera, Instagrama, TikToka itp. — osobna pamięć, bez ikonki. */
export function oknoWAplikacji(ua: string): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|Messenger|musical_ly|BytedanceWebview|TikTok|Snapchat|Pinterest\/|\bLine\/|LinkedInApp|\bGSA\//i.test(ua)
    || /; wv\)/.test(ua);
}

export function miejsce(d: { sklep: boolean; ikonka: boolean; ua: string }): Miejsce {
  if (d.sklep) return "sklep";
  if (d.ikonka) return "ikonka";
  return oknoWAplikacji(d.ua) ? "okno-w-aplikacji" : "przegladarka";
}

let naglowek: string | null = null;
export function ustawKontekst(m: Miejsce, trwala: boolean): void {
  naglowek = `${m}-${trwala ? "pamiec" : "bez-pamieci"}`;
}
export function naglowekKontekstu(): Record<string, string> {
  return naglowek ? { "X-App-Kontekst": naglowek } : {};
}
