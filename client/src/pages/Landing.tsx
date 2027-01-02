import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import { QrCode, X } from "lucide-react";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import type { CountryCode } from "libphonenumber-js";
import { api, ApiError } from "../lib/api";
import { applyAccent } from "../lib/themes";
import { saveRef } from "../lib/referral";
import { SUPPORTED_LANGS, LANG_LABELS } from "../lib/i18n";
import { APP_VERSION } from "../lib/version";
import { loadRecentSalons, removeRecentSalon, type RecentSalon } from "../lib/recentSalons";
import { hasAnySession } from "../lib/auth";
import { loadLastSalon } from "../lib/lastSalon";
import { celStartu, pierwszyStart } from "../lib/start";
import { wczytajKrok } from "../lib/krokKodu";
import { loadEntryCountry, saveEntryCountry, ENTRY_COUNTRIES } from "../lib/entryCountry";
import { countryFlagEmoji } from "@shared/phone";
import QrScanner from "../components/QrScanner";
import PhoneEntry from "../components/PhoneEntry";
import PamiecUwaga from "../components/PamiecUwaga";
import { decyzjaWyszukiwania, wartoSzukac } from "../lib/passwordSearch";
import type { EntryCapabilities, EntryMethod, SalonMatch } from "@shared/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// WEJŚCIE NUMEREM TELEFONU — wydane 2026-09-05 decyzją właściciela (1.0.47).
// Ścieżka zestawia klientce listę firm należących do NIEZALEŻNYCH
// administratorów danych; opis w polityce prywatności §2a. Każda lokalizacja
// decyduje sama przełącznikiem w panelu (`appEntry.phoneFind`) — aplikacja
// pokazuje ścieżkę tylko, gdy panel zgłasza `phoneFind: true`. Dawny rygiel
// `PHONE_ENTRY_RELEASED` i tryb testowy (5 tapnięć w wersję) usunięte.

// Czy wpis wygląda na numer telefonu (a nie na nazwę salonu): same cyfry,
// spacje, myślniki, nawiasy, ewentualny plus — i co najmniej 7 cyfr.
function wyglądaJakNumer(v: string): boolean {
  return /^\+?[\d\s\-().]+$/.test(v) && v.replace(/\D/g, "").length >= 7;
}

// EKRAN STARTOWY — próg aplikacji. Booktago jest jedną aplikacją dla wszystkich
// firm, więc zanim cokolwiek pokaże, musi wiedzieć, DO KTÓREGO salonu wchodzi
// ta osoba. Decyzja właściciela 2026-09-05: JEDNO POLE, ŻADNYCH WYBORÓW.
//   1. kod QR z wizytówki;
//   2. jedno pole: nazwa salonu (słowo, które recepcja mówi klientce —
//      w panelu nazywane „hasłem salonu") ALBO numer telefonu; aplikacja sama
//      poznaje, co wpisano. To samo pole rozumie po cichu dawne adresy
//      wizytówki i kody sieci.
// Kraj (hasła są unikalne w obrębie kraju, numer trzeba umieć odczytać)
// bierze się z telefonu i siedzi w jednej drobnej linijce „🇵🇱 PL · zmień".
// Nadal NIE MA tu wyszukiwarki ani podpowiadania w trakcie pisania: każde
// podpowiadanie po nazwie jest katalogiem, a katalog pozwala konkurencji
// wypisać klientów Booktago. WYJĄTEK od 1.0.59 (decyzja właściciela
// 2026-12-30): po zatwierdzeniu wpisu, który nie jest pełną nazwą, pokazujemy
// lokalizacje, których nazwa ZACZYNA SIĘ od wpisu (min. 4 znaki). Dopasowanie,
// limit wyników i limity zapytań są w panelu, patrz lib/passwordSearch.ts.
export default function Landing() {
  const [, navigate] = useLocation();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [scanning, setScanning] = useState(false);
  const [recent, setRecent] = useState<RecentSalon[]>(() => loadRecentSalons());
  const [country, setCountry] = useState<string>(() => loadEntryCountry());
  // Nazwa kraju w języku aplikacji („Polska", nie „PL") — klientka nie musi
  // znać kodów ISO. Gdy przeglądarka nie zna Intl.DisplayNames, zostaje kod.
  const countryName = (code: string) => {
    try {
      return new Intl.DisplayNames([i18n.language], { type: "region" }).of(code) || code;
    } catch {
      return code;
    }
  };
  const [countryOpen, setCountryOpen] = useState(false);
  // Numer w formacie międzynarodowym, gdy klientka weszła numerem — pole
  // zamienia się wtedy w krok „kod z SMS".
  // Start aplikacji (ikonka, sklep): trwająca sesja → ostatni salon; przerwane wpisywanie kodu → z powrotem do pola na kod.
  const [cel] = useState(() => (pierwszyStart() ? celStartu({ krok: wczytajKrok(), sesja: hasAnySession(), ostatniSalon: loadLastSalon() }) : null));
  const [phoneFlow, setPhoneFlow] = useState<string | null>(cel?.kind === "kod" ? cel.phone : null);
  // Lista „pasujące salony” po niepełnej nazwie (1.0.59). null = nie pokazujemy.
  const [matches, setMatches] = useState<SalonMatch[] | null>(null);
  // Co panel już umie. Domyślnie nic — wtedy ekran działa jak dotychczas
  // (pole = adres wizytówki). Po wdrożeniu panelu włącza się samo.
  const [caps, setCaps] = useState<EntryCapabilities>({ password: false, phoneFind: false });
  const { t, i18n } = useTranslation();
  const phoneFind = caps.phoneFind;

  // Ekran startowy = neutralna powłoka Booktago — zawsze domyślny niebieski
  // (kolor salonu wraca dopiero na ekranach salonu).
  useEffect(() => {
    applyAccent(null);
  }, []);

  useEffect(() => {
    if (cel?.kind === "przejdz") navigate(cel.path, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .entryCapabilities()
      .then(
        (c) =>
          alive &&
          setCaps({ password: c?.password === true, phoneFind: c?.phoneFind === true, passwordSearch: c?.passwordSearch === true }),
      )
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const pickCountry = (c: string) => {
    setCountry(c);
    saveEntryCountry(c);
    setCountryOpen(false);
  };

  // Wspólna logika wejścia (pole tekstowe i skaner QR). `method` = którędy
  // klientka weszła — licznik dla właściciela w panelu.
  async function openInput(raw: string, method: EntryMethod) {
    const v = raw.trim();
    if (!v) return;
    setMsg("");
    setMatches(null);
    if (v.toLowerCase().startsWith("t:")) {
      navigate(`/t/${v.slice(2)}?via=${method}`);
      return;
    }
    if (/^ML\d+$/i.test(v)) {
      setMsg(t("landing.mlNotSupported"));
      return;
    }
    if (UUID_RE.test(v)) {
      // Auto-rozpoznanie: najpierw salon, a gdy nie istnieje — tenant.
      setBusy(true);
      try {
        await api.salon(v);
        void api.entryEvent(method, { salonId: v });
        navigate(`/salon/${v}`);
      } catch {
        navigate(`/t/${v}?via=${method}`);
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    try {
      // 1. NAZWA SALONU (w panelu: hasło; dopasowanie dokładne, w obrębie
      //    kraju). Brak trafienia to zwykły 404 — wtedy próbujemy dawnego
      //    adresu wizytówki.
      if (caps.password) {
        try {
          const hit = await api.passwordLookup(v, country);
          if (hit?.salons?.length === 1) {
            void api.entryEvent(method, { salonId: hit.salons[0].salonId, tenantId: hit.tenantId });
            navigate(`/salon/${hit.salons[0].salonId}`);
            return;
          }
          if (hit?.salons?.length > 1) {
            // Kilka lokalizacji z tą nazwą → wybór wewnątrz TEJ firmy
            // (ekran kraj → miasto → salon, który już mamy). `via` niesie
            // metodę wejścia — licznik zgłosi ją, gdy klientka tapnie salon.
            navigate(`/t/${hit.tenantId}?via=${method}`);
            return;
          }
        } catch (e) {
          // 404 = nie ma takiej nazwy; adres wizytówki wciąż może zadziałać.
          // 429 = limit zapytań — to trzeba pokazać, próba adresu nic nie da.
          if (!(e instanceof ApiError)) throw e;
          if (e.status === 429) {
            setMsg(e.message);
            return;
          }
        }
      }
      // 2. Dawny adres wizytówki (slug) — działa dalej, po cichu.
      try {
        const { salonId } = await api.resolveSlug(v.toLowerCase());
        void api.entryEvent(method, { salonId });
        navigate(`/salon/${salonId}`);
        return;
      } catch (e) {
        // 404 = nie ma takiego adresu → próbujemy niepełnej nazwy. Awaria
        // serwera idzie do wspólnej obsługi niżej.
        if (!(e instanceof ApiError) || e.status >= 500) throw e;
      }
      // 3. NIEPEŁNA NAZWA (1.0.59): „vivimassage” → Żory i Pniówek do wyboru.
      //    Tylko z pola tekstowego (nie ze skanu QR) i tylko, gdy panel to umie.
      if (caps.password && caps.passwordSearch && method === "password" && wartoSzukac(v)) {
        try {
          const r = await api.passwordSearch(v, country);
          const d = decyzjaWyszukiwania(r?.salons);
          if (d.kind === "open") {
            void api.entryEvent(method, { salonId: d.salon.salonId, tenantId: d.salon.tenantId });
            navigate(`/salon/${d.salon.salonId}`);
            return;
          }
          if (d.kind === "pick") {
            setMatches(d.salons);
            return;
          }
        } catch (e) {
          if (!(e instanceof ApiError)) throw e;
          if (e.status === 429 || e.status >= 500) {
            setMsg(e.message);
            return;
          }
          // 404 = nic nie pasuje (albo wpis zbyt ogólny) → „Nie znaleziono”.
        }
      }
      setMsg(t("landing.notFound"));
    } catch (e) {
      // Awaria połączenia (5xx) to NIE „nie znaleziono" — mówimy prawdę,
      // żeby klientka nie sprawdzała nazwy w salonie, gdy padła sieć.
      const server = e instanceof ApiError && e.status >= 500;
      setMsg(server ? (e as Error).message : t("landing.notFound"));
    } finally {
      setBusy(false);
    }
  }

  // Jedno pole, dwie drogi: numer telefonu → krok „kod z SMS"; wszystko inne
  // → nazwa salonu. Klientka niczego nie wybiera.
  function go() {
    const v = value.trim();
    if (!v) return;
    setMsg("");
    setMatches(null);
    if (phoneFind && wyglądaJakNumer(v)) {
      const parsed = parsePhoneNumberFromString(v, country as CountryCode);
      if (!parsed?.isValid()) {
        setMsg(t("common.invalidPhone"));
        return;
      }
      setPhoneFlow(parsed.number);
      return;
    }
    void openInput(v, "password");
  }

  // Wynik skanu QR: linki z panelu (sieć /t/<id>, salon /salon/<id>, ?ref=);
  // surowy UUID/slug wpada do tej samej logiki co pole tekstowe.
  function handleQr(text: string) {
    setScanning(false);
    const v = text.trim();
    try {
      const u = new URL(v);
      const ref = u.searchParams.get("ref");
      if (ref) saveRef(ref.trim());
      const mT = u.pathname.match(/\/t\/([0-9a-f-]{36})/i);
      if (mT) {
        navigate(`/t/${mT[1]}?via=qr`);
        return;
      }
      const mS = u.pathname.match(/\/salon\/([0-9a-f-]{36})/i);
      if (mS) {
        void api.entryEvent("qr", { salonId: mS[1] });
        navigate(`/salon/${mS[1]}`);
        return;
      }
      const mR = u.pathname.match(/^\/r\/([A-Za-z0-9]+)$/);
      if (mR) {
        navigate(`/r/${mR[1]}`);
        return;
      }
      // Link ze slugiem (booktago.app/<slug>, app.booksero.com/<slug> albo
      // panel.*/<slug>) — host nie ma znaczenia, liczy się sama ścieżka
      // — ten sam QR z wizytówki działa w aparacie telefonu I w tym skanerze.
      const seg = u.pathname.split("/").filter(Boolean);
      if (seg.length === 1 && /^[a-z0-9-]{3,60}$/i.test(seg[0])) {
        void openInput(seg[0], "qr");
        return;
      }
      setMsg(t("qr.invalid"));
      return;
    } catch {
      /* nie URL — może UUID albo slug */
    }
    if (UUID_RE.test(v) || /^[a-z0-9-]{2,32}$/i.test(v)) {
      setValue(v);
      void openInput(v, "qr");
      return;
    }
    setMsg(t("qr.invalid"));
  }

  // Kraj ma znaczenie tylko, gdy panel rozumie nazwy albo numer — inaczej
  // byłby pytaniem bez sensu.
  const showCountry = caps.password || phoneFind;
  // Zalogowana klientka na ekranie startowym: numer nie jest jej do niczego potrzebny, a kosztowałby kolejny SMS.
  const ostatniSalon = hasAnySession() ? loadLastSalon() : null;
  const ostatniaNazwa = recent.find((s) => s.id === ostatniSalon)?.name;

  if (cel?.kind === "przejdz") return null; // przekierowanie w efekcie wyżej — bez mignięcia ekranu startowego

  return (
    <div className="max-w-md mx-auto min-h-screen p-6 flex flex-col">
      {/* Nagłówek Booktago + język. Człon „tago” w kolorze z logo (#0071E3),
          niezależnie od akcentu lokalizacji — to znak marki, nie kolor salonu. */}
      <div className="flex items-center gap-2 pt-1">
        <div className="w-9 h-9 rounded-xl bg-brand text-brand-contrast grid place-items-center font-extrabold text-lg">b</div>
        <div className="text-lg font-extrabold tracking-tight">
          Book<span className="text-[#0071E3]">tago</span>
        </div>
        <select
          value={(i18n.language || "pl").slice(0, 2)}
          onChange={(e) => i18n.changeLanguage(e.target.value)}
          className="ml-auto rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
          aria-label={t("common.language")}
        >
          {SUPPORTED_LANGS.map((l) => (
            <option key={l} value={l}>{LANG_LABELS[l]}</option>
          ))}
        </select>
      </div>

      <h1 className="text-2xl font-extrabold tracking-tight mt-8">{t("landing.title")}</h1>
      <p className="text-sm text-muted mt-1 mb-5">{t("landing.scanHint")}</p>

      {ostatniSalon && !phoneFlow && (
        <div className="rounded-2xl border border-line bg-surface p-3 mb-5">
          <p className="text-sm text-ink-2 mb-2">{t("landing.loggedIn")}</p>
          <button className="btn-primary" onClick={() => navigate(`/salon/${ostatniSalon}`)}>
            {t("landing.backToSalon")}{ostatniaNazwa ? `: ${ostatniaNazwa}` : ""}
          </button>
        </div>
      )}

      <button className="btn-primary flex items-center justify-center gap-2" onClick={() => { setMsg(""); setScanning(true); }}>
        <QrCode size={17} /> {t("landing.qr")}
      </button>

      {/* Ostatnio odwiedzane salony — powrót jednym dotknięciem. Pojawia się
          dopiero po pierwszym wejściu, bo dopiero wtedy aplikacja wie, o który
          salon chodzi. Klient bywa w kilku sieciach — stąd lista. */}
      {recent.length > 0 && (
        <div className="mt-5">
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2">
            {t("landing.recent")}
          </h2>
          <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
            {recent.map((s) => (
              <div key={s.id} className="flex items-center">
                <button
                  onClick={() => {
                    void api.entryEvent("recent", { salonId: s.id });
                    navigate(`/salon/${s.id}`);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-3 p-3 text-left"
                >
                  {s.logo ? (
                    <img src={s.logo} alt="" className="w-9 h-9 rounded-xl object-cover shrink-0" />
                  ) : (
                    <span className="w-9 h-9 rounded-xl bg-brand text-brand-contrast grid place-items-center font-extrabold shrink-0">
                      {/* Array.from, nie charAt — nazwa może zaczynać się od
                          znaku spoza podstawowego zakresu (emoji), którego
                          charAt rozcina na pół. */}
                      {Array.from(s.name.trim())[0]?.toUpperCase() || "S"}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm font-bold truncate">{s.name}</span>
                    {s.city && <span className="block text-xs text-muted truncate">{s.city}</span>}
                  </span>
                </button>
                <button
                  onClick={() => { removeRecentSalon(s.id); setRecent(loadRecentSalons()); }}
                  className="p-3 text-muted shrink-0"
                  aria-label={t("landing.recentRemove", { name: s.name })}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 my-5">
        <span className="flex-1 h-px bg-line" />
        <span className="text-[11px] text-muted">{t("landing.or")}</span>
        <span className="flex-1 h-px bg-line" />
      </div>

      <PamiecUwaga />
      {phoneFlow ? (
        <PhoneEntry phone={phoneFlow} onBack={() => setPhoneFlow(null)} />
      ) : (
        <>
          <label htmlFor="booksero-entry" className="text-[11px] font-bold text-ink-2">
            {phoneFind ? t("landing.codeLabelBoth") : t("landing.codeLabel")}
          </label>
          {/* autoComplete="off" + nazwa pola bez słowa „password"/„hasło":
              Chrome podstawiał tu z autouzupełniania NAZWĘ FIRMY albo numer
              telefonu zapamiętane z innych formularzy, a klientka brała to za
              podpowiedź aplikacji. Nazwa z „password" włączyłaby z kolei
              menedżer haseł. */}
          <input
            name="booksero-entry"
            id="booksero-entry"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (matches) setMatches(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && go()}
            placeholder={phoneFind ? t("landing.placeholderBoth") : t("landing.placeholder")}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            data-lpignore="true"
            data-1p-ignore="true"
            className="w-full mt-1.5 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink outline-none focus:ring-2 focus:ring-brand"
          />
          <button onClick={go} disabled={!value.trim() || busy} className="btn-primary mt-3">
            {busy ? t("common.loading") : t("welcome.start")}
          </button>

          {/* Kraj salonu — OPISANY (decyzja właściciela 2026-09-05: sama flaga
              „PL · zmień" nic nie mówiła). Nazwy salonów są unikalne w obrębie
              kraju (dwie obce firmy „BBeauty" — Koszalin i Rzym — nie
              kolidują), a numer telefonu czytamy według kraju. Domyślnie
              z telefonu; lista rozwija się po tapnięciu „zmień". */}
          {showCountry && (
            <div className="mt-3 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs">
              <div className="text-ink">
                <span className="font-bold">{t("landing.country")}:</span>{" "}
                {countryOpen ? (
                  <select
                    autoFocus
                    value={country}
                    onChange={(e) => pickCountry(e.target.value)}
                    onBlur={() => setCountryOpen(false)}
                    aria-label={t("landing.country")}
                    className="rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink"
                  >
                    {ENTRY_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {countryFlagEmoji(c)} {countryName(c)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span>
                    {countryFlagEmoji(country)} {countryName(country)} ·{" "}
                    <button onClick={() => setCountryOpen(true)} className="text-brand font-semibold">
                      {t("landing.countryChange")}
                    </button>
                  </span>
                )}
              </div>
              <p className="mt-1 text-muted">{t("landing.countryHint")}</p>
            </div>
          )}

          {msg && <p className="text-xs text-red-400 mt-3">{msg}</p>}

          {/* Pasujące salony po niepełnej nazwie (1.0.59). Tapnięcie = to samo,
              co wpisanie pełnej nazwy tej lokalizacji. */}
          {matches && matches.length > 1 && (
            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2">{t("landing.pickMatch")}</p>
              <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
                {matches.map((s) => (
                  <button
                    key={s.salonId}
                    onClick={() => {
                      void api.entryEvent("password", { salonId: s.salonId, tenantId: s.tenantId });
                      navigate(`/salon/${s.salonId}`);
                    }}
                    className="w-full flex items-center gap-3 p-3 text-left"
                  >
                    {s.logo ? (
                      <img src={s.logo} alt="" className="w-9 h-9 rounded-xl object-cover shrink-0" />
                    ) : (
                      <span className="w-9 h-9 rounded-xl bg-brand text-brand-contrast grid place-items-center font-extrabold shrink-0">
                        {Array.from(s.name.trim())[0]?.toUpperCase() || "S"}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block text-sm font-bold truncate">{s.name}</span>
                      {s.city && <span className="block text-xs text-muted truncate">{s.city}</span>}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Nowa klientka bez kodu, nazwy ani kartoteki: aplikacja jest wejściem
          dla klientek salonu, nie miejscem szukania salonów — mówimy to wprost.
          Wersja widoczna BEZ logowania — diagnostyka „czy telefon ma świeżą
          aplikację" nie może wymagać zalogowania. */}
      <p className="mt-auto pt-6 text-[11px] text-muted text-center">
        <span className="block">{t("landing.firstTime")}</span>
        <span className="block mt-1">{t("landing.privacyNote")}</span>
        <span className="block mt-1 opacity-70 select-none">Booktago v{APP_VERSION}</span>
      </p>

      {scanning && <QrScanner onResult={handleQr} onClose={() => setScanning(false)} />}
    </div>
  );
}
