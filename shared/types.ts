// Kontrakt danych z publicznego API Booksero — zweryfikowany na
// booksero @ claude/hej-5yvvly. Szczegóły: docs/API-KONTRAKT.md.

// ── Tenant (hierarchia kraj → miasto → salon) ─────────────────────────────
// ZALEŻNOŚĆ: endpoint /api/public/tenant/:tenantId trzeba dodać w Booksero
// (ARCHITEKTURA §8.1). Kształt poniżej to nasz docelowy kontrakt.
export interface Tenant {
  id: string;
  name: string;
  logo?: string | null;
  countries: TenantCountry[];
}
export interface TenantCountry {
  country: string; // ISO 3166-1 alpha-2
  cities: TenantCity[];
}
export interface TenantCity {
  city: string;
  salons: TenantSalonRef[];
}
export interface TenantSalonRef {
  id: string; // salons.id (UUID) — przyjmuje je API rezerwacji
  name: string;
  address?: string | null;
}

// ── Publiczne dane salonu (GET /api/public/book/:salonId) ─────────────────
export interface SalonPublic {
  salon: {
    id: string;
    name: string;
    address?: string | null;
    city?: string | null;
    postalCode?: string | null;
    phone?: string | null;
    email?: string | null;
    openingHours?: unknown;
    logo?: string | null;
    currency: string; // waluta salonu (ceny usług ją dziedziczą)
    // Kraj lokalizacji (ISO 3166-1 alpha-2) — domyślny kraj pola telefonu
    // (SPEC-telefony-e164). Brak → PhoneInput używa PL.
    country?: string | null;
    // Tenant salonu — potrzebny do logowania klienta w kontekście sieci
    // (SPEC-logowanie-klienta; pojawi się po wdrożeniu w Booksero).
    tenantId?: string | null;
  };
  profile: {
    description?: string | null;
    gallery?: string[] | null;
    coverImage?: string | null;
    mapUrl?: string | null;
    socialLinks?: unknown;
    theme?: string | null;
    // Kolor akcentu aplikacji BookSero (SPEC-akcent-aplikacji) — nazwa z palety
    // lub #RRGGBB. Brak = domyślny niebieski.
    appAccent?: string | null;
  } | null;
  settings: BookingSettings;
  // Suwaki funkcji aplikacji per tenant (SPEC-bonusy). Pojawiają się po
  // wdrożeniu backendu; brak = traktujemy jak wyłączone.
  appFeatures?: AppFeatures;
  // Aktywne promocje czasowe salonu (do banera + sekcji Promocje).
  promotions?: Promotion[];
}

// Rabat czasowy salonu do WYŚWIETLENIA (SPEC-promocje-publiczne).
export interface Promotion {
  id: string;
  name: string;
  daysOfWeek: number[]; // 1=pon..7=nd
  timeFrom: string; // "HH:MM"
  timeTo: string;
  discountType: "percent" | "amount";
  discountValue: number;
  allServices: boolean;
  serviceIds: string[] | null;
}

export interface BookingSettings {
  minAdvanceMinutes: number;
  maxAdvanceDays: number;
  slotIntervalMinutes: number;
  allowCancellation: boolean;
  cancellationDeadlineMinutes: number;
  requirePhone: boolean;
  requireEmail: boolean;
  welcomeMessage?: string | null;
  prepaymentEnabled: boolean;
  [k: string]: unknown; // pozostałe pola prepayment*
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
}

export interface Service {
  id: string;
  name: string;
  description?: string | null;
  durationMinutes: number;
  price: string;
  categoryId?: string | null;
  prepaymentEnabled: boolean;
  prepaymentAmount: string;
}

export interface StaffMember {
  id: string;
  firstName: string;
  lastName?: string | null;
  displayName?: string | null;
  avatar?: string | null;
  bio?: string | null;
}
export type TeamMember = StaffMember;

// Booksero zwraca opinie zanonimizowane (imię + inicjał); kształt luźny.
export type Review = Record<string, unknown>;

// GET availability → tablica wolnych slotów (available zawsze true).
export interface Slot {
  time: string; // "HH:MM"
  available: boolean;
  // Rabat czasowy (happy hours) — podgląd; wiążące naliczenie robi serwer
  // przy rezerwacji (SPEC-rabaty-czasowe).
  discount?: {
    name: string;
    type: "percent" | "amount";
    value: number;
    priceAfter: string;
  } | null;
}

// POST appointments — body (zod onlineBookingSchema po stronie Booksero).
export interface BookingRequest {
  serviceId: string;
  staffId: string; // konkretne id albo "any" (tylko w trybie pary)
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  notes?: string;
  // Tryb pary (2 osoby jednocześnie):
  partySize?: number; // 1–2
  serviceId2?: string;
  staffId2?: string;
  secondClientName?: string;
  // Telefon 2. osoby — bez niego serwer NIE zakłada jej kartoteki (brak punktów,
  // brak prośby o opinię, wizyta nie trafia do jej „Moich wizyt"). Przy trybie
  // „niespodzianka" pole musi być POMINIĘTE (undefined), nigdy pusty string.
  secondClientPhone?: string;
}

// ── Bonusy Etap A (SPEC-bonusy-etap-A) ──
// Suwaki funkcji aplikacji per tenant — pojawią się w odpowiedziach
// tenant/salon po wdrożeniu backendu.
export interface AppFeatures {
  loyalty?: boolean;
  referrals?: boolean;
  codesNotebook?: boolean;
  timeDiscounts?: boolean;
}

// ── Moje kody (SPEC-bonusy-etap-B2) ──
export interface ClientVoucherItem {
  code: string;
  originalValue: string;
  remainingValue: string;
  currency: string;
  status: string; // active | used | expired (wg backendu)
  expiresAt?: string | null;
  origin?: string | null; // za co wydany (referral itd.)
}

export interface SavedCodeItem {
  id: string;
  code: string;
  note?: string | null;
  isUsed: boolean;
  createdAt: string;
}

export interface ClientCodesState {
  vouchers: ClientVoucherItem[];
  notes: SavedCodeItem[];
}

// ── Polecenia SMS (SPEC-bonusy-etap-B) ──
export type ReferralStatus = "sent" | "joined" | "rewarded" | "expired";

export interface ReferralItem {
  id: string;
  phoneMasked: string;
  status: ReferralStatus;
  sentAt: string;
  rewardGranted: boolean;
}

export interface ReferralsState {
  sentThisMonth: number;
  monthlyLimit: number;
  items: ReferralItem[];
}

export interface LoyaltyTier {
  name: string;
  minPoints: number;
  color?: string | null;
}

export interface LoyaltyRewardItem {
  id: string;
  name: string;
  pointsCost: number;
  rewardType: string;
  rewardValue?: string | null;
  canAfford: boolean;
  claimStatus?: string | null; // "pending" gdy zgłoszono odbiór
}

export interface LoyaltyState {
  joined: boolean;
  joinBonus?: number;
  balance?: number;
  lifetime?: number;
  tier?: { name: string; color?: string | null } | null;
  nextTier?: { name: string; minPoints: number; missing: number } | null;
  tiers?: LoyaltyTier[];
  rewards?: LoyaltyRewardItem[];
  pendingClaims?: { id: string; rewardName: string; requestedAt: string }[];
}

// ── Logowanie klienta + self-service (SPEC-logowanie-klienta) ──
export interface ClientMe {
  name: string;
  // UWAGA: `phone` to SAME CYFRY z tokenu (np. "48530012345", bez plusa).
  // NIE WOLNO go wstawiać do pola telefonu z wyborem kraju — nie da się
  // odróżnić „ma już kierunkowy" od „numer krajowy", więc prefiks się dublował
  // (+48 48 530…) i walidacja blokowała przycisk rezerwacji. Zostawione
  // wyłącznie dla zgodności wstecz.
  phone: string;
  // Numer ROZŁOŻONY przez serwer — tego używamy w formularzach.
  phoneE164?: string | null; // "+48530012345"; null = numeru nie da się zinterpretować
  phoneNational?: string | null; // "530012345" — część krajowa
  phoneCountry?: string | null; // "PL" — do selektora kraju
  tenantId: string;
  salons: { id: string; name: string }[];
}

export interface ClientAppointment {
  id: string;
  bookingCode: string;
  startAt: string; // ISO
  endAt: string; // ISO
  status: string;
  serviceName: string;
  staffName: string;
  salonId: string;
  salonName: string;
  // Strefa czasowa LOKALIZACJI (IANA, np. "Europe/London") — godzinę wizyty
  // formatujemy w niej, nie wg zegara telefonu. Per wizyta, bo jeden klient
  // może mieć wizyty w kilku krajach. Brak → Europe/Warsaw.
  salonTimezone?: string | null;
  // Wizyta dla DWÓCH osób. Pola opcjonalne: dopóki backend ich nie wysyła,
  // lista wygląda jak dotąd (bez oznaczenia pary).
  partySize?: number;
  // Dane TEJ DRUGIEJ osoby — z punktu widzenia oglądającego. Rezerwujący widzi
  // tu osobę towarzyszącą, a osoba towarzysząca widzi rezerwującego.
  companionName?: string | null;
  companionServiceName?: string | null;
  companionStaffName?: string | null;
  cancellationToken?: string | null; // tylko przyszłe booked/confirmed
  // Czy zalogowany klient może odwołać tę wizytę (SPEC-rezerwacja-zalogowanego §4)
  // — działa też dla wizyt założonych w panelu (bez tokenu anulowania).
  canCancel?: boolean;
}

// POST appointments → 201
export interface BookingResult {
  id: string;
  bookingCode: string;
  startAt: string; // ISO
  endAt: string; // ISO
  service: string;
  staffName: string; // faktycznie przydzielony pracownik (istotne przy "any")
  message: string;
  prepaymentRequired: boolean;
  prepaymentAmount?: string;
  // Naliczony rabat czasowy (SPEC-rabaty-czasowe §2.2) — cena łączna po rabacie.
  discountApplied?: { name?: string; priceAfter?: string } | null;
  // Rezerwacja pary (ZLECENIE-aplikacja-para §4) — do ekranu potwierdzenia.
  partySize?: number;
  secondClientName?: string;
  serviceName2?: string;
  // false przy WYŁĄCZONEJ niespodziance = numer 2. osoby nie doszedł albo był
  // nieprawidłowy → warto o tym uprzedzić, bo nie zbierze punktów.
  secondClientHasCard?: boolean;
}

// ── Skrzynka powiadomień klienta (SPEC-skrzynka-powiadomien) ──
// title/body przychodzą z backendu JUŻ przetłumaczone (X-Locale) i oczyszczone
// z HTML; salon_message jest dosłowny w języku autora (celowo bez tłumaczenia).
export interface ClientNotification {
  id: string;
  kind: string; // rozszerzalny — nieznany typ pokazujemy neutralnie
  title: string;
  body: string;
  url?: string | null; // ścieżka w aplikacji, https zewnętrzny albo null
  salonId?: string | null;
  createdAt: string; // ISO — kursor stronicowania (param before)
  readAt?: string | null;
}

// ── Zgody klientki (SPEC-zgody-klientek) — rejestr RODO ──
// Cztery typy. UWAGA: image_store (przechowywanie w kartotece) i image_publish
// (publikacja na zewnątrz) to DWIE RÓŻNE rzeczy i nie wolno ich łączyć w jeden
// przełącznik — klientka musi móc zgodzić się na dokumentację „przed i po",
// odmawiając mediów społecznościowych.
export type ConsentType = "marketing" | "reviews" | "image_store" | "image_publish";

export interface ConsentHistoryItem {
  id: string;
  // Stare wpisy mogą mieć "image" (bez podkreślnika) — wyświetlamy je jak
  // image_publish. W `stan` i `zakres` ta wartość nigdy nie wystąpi.
  consentType: string;
  grantedAt: string;
  revokedAt: string | null;
  source: string; // język wewnętrzny salonu — NIE pokazujemy klientce
  note: string | null;
}

export interface ConsentsState {
  stan: Partial<Record<ConsentType, boolean>>;
  zakres: ConsentType[]; // których zgód lokalizacja w ogóle używa
  brakujace?: string[]; // dane dla panelu recepcji — aplikacja tego NIE pokazuje
  historia: ConsentHistoryItem[];
}

// ── Wejście do salonu bez kodu QR (ZLECENIE-panel-haslo-salonu-i-wejscie-po-numerze) ──
// Co panel już umie. Dopóki punktu nie ma (404), aplikacja zakłada false/false:
// pole hasła działa jak dawne pole adresu wizytówki, ścieżka po numerze jest
// ukryta. Po wdrożeniu panelu aplikacja włącza obie rzeczy sama.
export interface EntryCapabilities {
  password: boolean;
  phoneFind: boolean;
  // 1.0.59: panel umie podać lokalizacje, których nazwa ZACZYNA SIĘ od wpisu
  // („vivimassage” → Żory i Pniówek). Bez tego aplikacja nie pyta o listę.
  passwordSearch?: boolean;
  // Panel uznaje kod z jednego ekranu na drugim (po numerze ↔ logowanie salonu) — wtedy pokazujemy „Mam już kod".
  sharedCodes?: boolean;
}

// Jedna pozycja listy „pasujące salony” — lokalizacje mogą być z różnych firm.
export interface SalonMatch {
  tenantId: string;
  tenantName: string;
  salonId: string;
  name: string;
  city?: string | null;
  logo?: string | null;
}

// Trafienie hasłem salonu — firma + lokalizacje, które to hasło noszą.
export interface PasswordHit {
  tenantId: string;
  tenantName: string;
  salons: { salonId: string; name: string; city?: string | null; logo?: string | null }[];
}

// „Masz kartotekę w…" — po weryfikacji kodu SMS.
export interface FindResult {
  ticket: string;
  tenants: {
    tenantId: string;
    tenantName: string;
    salons: { salonId: string; name: string; city?: string | null; logo?: string | null }[];
  }[];
}

export type EntryMethod = "qr" | "password" | "phone" | "recent" | "link";
