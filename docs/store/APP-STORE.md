# Booksero w App Store (iOS) — stan i plan

Stan na 2026-12-23.

## W PRZYGOTOWANIU — wersja 1.1.4 (7): ankieta wiekowa Apple
- Po co: nowe pytania ankiety wiekowej (Shared Location, Dating and
  Relationships) wchodzą dopiero z następną wersją. Szkic 1.1.4 w App Store
  Connect już jest (nie zakładać drugiego); dostępność 172 kraje (bez Chin
  kontynentalnych, Rosji, Białorusi).
- Repo: tylko wersja 1.1.4 / build 7, bez zmian w kodzie.
- Termin: do recenzji najpóźniej 4.01.2027, w sklepie przed 12.01.2027.
  Przeprowadzka panelu i bazy do Europy zrobiona 22.12.2026 rano — budowa
  i testy od 23.12.2026 (decyzja Artura 23.12, 10:48: bez dodatkowych poprawek;
  Xcode 26 wystarcza, SDK iOS 27 wymagane od kwietnia 2027).
- Sprawdzenie odczytem 23.12: booktago.app odpowiada (/api/health 200,
  wersja strony 1.0.58), łączy się z panelem (entry-capabilities 200,
  resolve vivimassage-zory → salonId), apple-app-site-association OK.
- Aplikacja łączy się tylko z https://booktago.app (Replit „Klient App”);
  ten serwer woła panel adresem z sekretu BOOKSERO_API_BASE — po przeprowadzce
  panelu sprawdzić/zmienić ten sekret, nowy build iOS niepotrzebny.
- NIE klikać Add for Review bez zgody Artura.


## WYSŁANE DO RECENZJI — 2026-12-10 18:14, wersja 1.1.3 (6): push przez Firebase (publikacja 210, PLAN 145)
- STAN 18:14: App Store Connect „Waiting for Review”. What's New w 8 językach
  (push + stabilność), notatki dla recenzenta uzupełnione o push.
- Strona 1.0.57 (6004757) opublikowana 17:50 — naprawiony czarny ekran po
  logowaniu w 1.1.3 (baner PushReprompt czytał `Notification.permission`,
  którego w WKWebView nie ma). Bez nowego buildu iOS.
- Test TestFlight (iPhone Artura): logowanie OK, zgoda na powiadomienia,
  telefon zarejestrowany w FCM (CRM Diagnostyka: 1 urządzenie). Testowego
  pusha nie wysyłano (decyzja Artura) — pierwsze prawdziwe powiadomienie
  sprawdzić po publikacji.
- Uwaga z testu: QR z wizytówki (panel.booktago.com/svp) otwiera Safari, nie
  aplikację — propozycja: QR dla klientek z aplikacją na booktago.app/<slug>
  (zlecenie dla panelu do decyzji Artura).

### Wgranie do App Store Connect — 2026-12-10 17:02
- STAN 17:03 (Claude w Chrome + Artur):
  - Replit „Klient App”: 08c8dd8, build OK, Republish (strona 1.0.56).
  - Mac: git pull 08c8dd8, GoogleService-Info.plist z Firebase podmieniony
    (booktago-beb5e, com.booksero.app), `pod install` OK (9 podów).
  - Xcode: Team VIVI ESTETIC, podpisywanie automatyczne; Background Modes →
    Remote notifications było; sekcji Push Notifications nie było —
    Artur dodał ją przez + Capability (zmiany w projekcie na Macu do
    sprawdzenia `git diff` i ewentualnego przeniesienia do repo).
  - Archive 1.1.3 (6) bez błędów (6 ostrzeżeń: `token(completion:)`
    deprecated, porównanie WKFrameInfo z nil, ikony 4x/8x — jak w 1.1.x).
  - Distribute → App Store Connect: „Uploaded with warnings” 17:02.
    Ostrzeżenie Apple: build z SDK iOS 26.5; od kwietnia 2027 wymagany
    Xcode 27 / SDK iOS 27.
  - Dalej: przetworzenie w TestFlight → test wg planu (Profil → Powiadomienia,
    Diagnostyka „Push iPhone (Firebase)”, piaskownica, push tylko do siebie)
    → wersja 1.1.3 → Add for Review.
- Repo: powłoka z Firebase Messaging (AppDelegate.swift, PushNotifications.swift,
  WebView.swift), strona 1.0.56 zgłasza token FCM panelowi (transport "fcm").
- `ios/src/Booksero/GoogleService-Info.plist` w repo to WZÓR szablonu — przed
  Archive podmienić go na Macu plikiem z Firebase (projekt booktago-beb5e,
  aplikacja iOS com.booksero.app). Prawdziwego pliku NIE commitujemy (repo
  publiczne). Bez podmiany aplikacja działa jak 1.1.2 (bez pushy).
- Push Notifications: `aps-environment = production` w Entitlements.plist,
  identyfikator com.booksero.app z Push Notifications, klucz APNs 3GN8S2RVJF
  w Firebase. Test przez TestFlight (produkcyjne APNs), nie z Xcode na kablu.

## PLANY (iOS)
- **Firebase przez Swift Package Manager zamiast CocoaPods.** `pod install`
  (2026-12-10) ostrzega: FirebaseCore przez CocoaPods wycofany, nowe wersje
  Firebase po październiku 2026 tylko przez SPM. Przenieść Firebase/Messaging
  do SPM (usunąć Podfile i Pods, pracować na .xcodeproj) — przed następną
  potrzebną aktualizacją Firebase.
- **Xcode 27 / SDK iOS 27 przed kwietniem 2027.** Apple przy wysyłce 1.1.3
  ostrzegł, że od kwietnia 2027 buildy muszą być z Xcode 27 (SDK iOS 27).
  Pierwsza wersja wysyłana po tej dacie musi być zbudowana nowym Xcode.
- Drobne ostrzeżenia buildu do sprzątnięcia przy okazji: zestaw ikon
  (skale 4x/8x), porównanie WKFrameInfo z nil w WebView.swift.

## WYSŁANE DO RECENZJI — 2026-10-22, wersja 1.1.2 (5)
- 1.1.1 (sama lista CFBundleLocalizations) NIE zmieniła wiersza „Języki”
  w App Store — nadal „Angielski”. 1.1.2 (main a146482) dodaje 16 folderów
  <język>.lproj/InfoPlist.strings (nazwa + opis zgody na aparat). Po
  publikacji sprawdzić wiersz „Języki”.
- Karta sklepu: EN, PL + nowe DE, NL, FR, NB, SV, UK (opisy, słowa
  kluczowe, Support URL, What's New; Privacy URL booktago.app/privacy).
- Apple odrzucił nazwę „Booktago” w lokalizacjach cs, es, it, hr, el, tr,
  fi („app name already being used” — rezerwacja innego konta, nie nasza;
  w koncie jest jedna aplikacja). Tam karta angielska. Bułgarskiego nie ma
  w App Store Connect. Opcje na później: znak towarowy + claim albo wariant
  nazwy w tych językach (decyzja właściciela).

## WYSŁANE DO RECENZJI — 2026-10-21, wersja 1.1.1 (4)
- Powód: App Store pokazywał „Języki: Angielski” — powłoka deklarowała tylko
  en. Build z main afe1a4d: CFBundleLocalizations (16 języków, norweski jako
  nb), knownRegions, DEVELOPMENT_TEAM 9WBP3PU6FA wpisany w projekt.
- „What's New” EN/PL o liście 16 języków; notatka dla recenzenta: 1.1.1 bez
  zmian funkcjonalnych. Po publikacji sprawdzić wiersz „Języki” w App Store.
- Sekcja „Dostawca” (DUNS, adres, telefon, e-mail) to wymóg DSA dla firm
  w UE — nie do ukrycia; telefon można zmienić w App Store Connect → Business.

## WYSŁANE DO RECENZJI — 2026-10-19 23:39, wersja 1.1 (3) „Booktago”
- Build z main 8e01b6a (MARKETING_VERSION 1.1, build 3), Team 9WBP3PU6FA;
  nazwa w App Store Connect: Booktago, podtytuł EN „Salon bookings &
  rewards”, PL „Wizyty w salonie i nagrody”. Lokalizacje karty: English (U.S.)
  i Polish (teksty z `BOOKTAGO-WPISY.md`).
- Zrzuty: Apple ma nowe pola „iPhone with Dynamic Island” — medium
  (1206×2622) i large (1320×2868); stare 1284×2778 już nie przechodzą.
  10 zrzutów w obu rozmiarach + 5 iPad 13" (2064×2752).
- Polityka: EN https://booktago.app/privacy, PL
  https://booktago.app/polityka-prywatnosci; Support URL https://booktago.app.
- Notatka dla recenzenta: numer testowy wpisuje się na EKRANIE STARTOWYM
  (otwiera wyłącznie salon demo — w prawdziwej firmie, np. VIVIZory, stały
  kod jest „nieprawidłowy” z założenia, `server/services/recenzent.ts`
  w panelu). Wydanie: automatyczne po akceptacji.
- 2026-10-20: wersja 1.1 już w App Store jako Booktago, ale jako deweloper
  widnieje „Booksero” (pole Company Name z pierwszej aplikacji, nie do zmiany
  w App Store Connect). Prośba do Apple Developer Support o zmianę na
  VIVI ESTETIC SP. Z O.O.: Membership and Account → Account Information
  Update, Case ID 103003170843 (odpowiedź mailem na developer@viviestetic.eu).

## ODRZUCONE 2026-09-15 — Guideline 2.1 „Information Needed" (nowe konto)
Apple prosi o nagranie ekranu z fizycznego iPhone'a + 6 odpowiedzi.
Tekst odpowiedzi i kolejność nagrania: `APPLE-REVIEW-ODPOWIEDZ-2.1.md`.
Aplikacja na iPhone'a przez TestFlight (Internal Testing, build 1.0 (1)).

## WYSŁANE DO RECENZJI — 2026-09-14 00:15, status „Waiting for Review"
- App Store Connect: Apple ID aplikacji 6811678561, SKU `booksero`, wersja
  1.0, build 1.0 (1). Submission ID 71477060-0540-4f31-bb43-a04b8dd82be6.
- Wynik przyjdzie mailem na developer@viviestetic.eu (zwykle 1–3 dni).
  Odrzucenie → treść w App Store Connect → App Review; poprawki, nowy
  Archive (podbić build number w Xcode: General → Build), Add for Review.
- Co jest w zgłoszeniu: opis EN, 8 zrzutów iPhone 6,9" (1284×2778 lub
  1320×2868), 1 zrzut iPad 13" (2064×2752), ikona RGB, ocena wieku 4+,
  polityka `https://app.booksero.com/privacy`, App Privacy (imię, e-mail,
  telefon, ID użytkownika, ID urządzenia, dane użycia — App Functionality,
  powiązane z użytkownikiem, bez śledzenia), cena Free, 175 krajów,
  „regulated medical device: No", dane do logowania dla recenzenta (numer
  testowy ze stałym kodem — te same co dla Google).
- Podpisywanie w Xcode: Team VIVI ESTETIC SP. Z O.O. (9WBP3PU6FA),
  automatyczne. Uwaga: Archive wymaga zarejestrowanego urządzenia w
  zespole — zarejestrowaliśmy Maca przez uruchomienie celu
  „My Mac (Designed for iPad)"; iPhone nie był potrzebny.
- Push na iOS NIE jest skonfigurowany (Firebase placeholder) — decyzja
  odłożona na po pierwszej publikacji.

## Zrobione
- Apple ID firmowe: `developer@viviestetic.eu` (2FA na telefon firmowy).
- Zgłoszenie do Apple Developer Program jako **Organization**
  (VIVI ESTETIC SP. Z O.O., D-U-N-S ten sam co dla Google).
  **Enrollment ID: 3F2QU4WGT3** (2026-09-09). Apple weryfikuje uprawnienie
  do podpisywania umów (1–3 dni robocze, możliwy telefon), potem mail
  z linkiem do opłaty 99 USD/rok.
- Xcode 26.6 zainstalowany (pobrany z developer.apple.com, App Store
  odmawiał). Homebrew + CocoaPods 1.17 na Macu. Projekt `ios/src` po
  `pod install` buduje się i działa w symulatorze iPhone 17 Pro Max
  (2026-09-09): bez paska adresu, salon, usługi, rezerwacja OK.

## Do zrobienia (po opłacie) — WYKONANE 2026-09-13/14, zostawione jako zapis
1. App Store Connect → nowa aplikacja: nazwa „Booksero", Bundle ID
   `com.booksero.app` (ten sam identyfikator co Android — osobna
   przestrzeń, nie koliduje), SKU `booksero`.
2. Paczka iOS: PWABuilder → iOS → Xcode project (bundle id jak wyżej,
   nazwa Booksero, `https://app.booksero.com`). Otworzyć w Xcode, podpisać
   kontem firmy, Archive → Distribute → App Store Connect.
3. Wpis w sklepie: teksty z `OPIS-SKLEP-TLUMACZENIA.md` (App Store ma
   osobne limity: podtytuł 30 zn., opis 4000, „słowa kluczowe" 100 zn.),
   ikona 1024×1024 (bez przezroczystości), zrzuty 6,7"/6,5" i 5,5".
4. Polityka prywatności: ten sam adres. „App Privacy" (odpowiednik
   Bezpieczeństwa danych): imię, e-mail, telefon, identyfikator użytkownika,
   historia rezerwacji; brak śledzenia.
5. Recenzja Apple: zasada 4.2 (minimum functionality) — opakowana strona
   bywa odrzucana. Argumenty: logowanie, rezerwacje, program bonusowy,
   powiadomienia. Konto testowe dla recenzenta (numer + stały kod — to samo
   zlecenie dla panelu co dla Google).

## Ograniczenia techniczne opakowania iOS (do rozstrzygnięcia)
- **Push**: w WKWebView nie działa Web Push. Opcje: (a) natywne APNs
  w opakowaniu + mostek do strony, (b) bez push w wersji sklepowej, push
  tylko w PWA z Safari. Decyzja właściciela przed wysłaniem do recenzji.
- **Kod SMS**: na iOS nie ma WebOTP; działa autouzupełnianie z klawiatury
  (pole `autocomplete="one-time-code"`) — sprawdzić w polu kodu.
- **Skaner QR**: kamera w WKWebView wymaga uprawnienia NSCameraUsageDescription
  w Info.plist (PWABuilder dodaje).

## Trzy punkty przed pierwszą wysyłką (ustalone 2026-09-13)

### 1. Usunięcie konta w aplikacji (Apple 5.1.1(v))
**Stan 2026-09-13: WDROŻONE w wersji szczupłej (1.0.50).** Właściciel
zawęził zakres do warstwy 1: usuwamy dostęp do aplikacji (sesje,
urządzenia push, znaczniki), kartoteka zostaje u salonu; aplikacja NIE
składa żądania usunięcia kartoteki. Panel: `POST
/api/public/client/account/delete-request` (poz. 490). Aplikacja: Profil →
Usuń konto → potwierdzenie → ekran końcowy. Polityka §7 zaktualizowana.
Pierwotna propozycja (dwie warstwy) poniżej — dla zapisu.

Decyzja pierwotna: dwie warstwy. Dane aplikacji (sesje, push) usuwamy natychmiast
jako operator; kartoteka należy do salonu, więc aplikacja SKŁADA żądanie
usunięcia (RODO art. 17) do każdego salonu z kartoteką pod tym numerem,
a salon realizuje je w panelu w 30 dni. Apple akceptuje inicjowanie
usunięcia w aplikacji z jasną informacją o czasie i administratorze.
- Panel: `docs/ZLECENIE-panel-usuniecie-konta-w-aplikacji.md` (repo panelu):
  punkt `POST /api/public/client/account/delete-request`, tabela żądań,
  ekran „Żądania usunięcia danych", anonimizacja, SMS/e-mail potwierdzenia.
- Aplikacja (do zrobienia po wdrożeniu panelu): Profil → „Usuń konto" →
  ekran z wyjaśnieniem dwóch warstw → potwierdzenie → wywołanie dla każdej
  zapamiętanej sesji → wyczyszczenie localStorage → ekran „Przyjęliśmy
  żądanie" z listą salonów i datą. Polityka §7 uzupełniona.

### 2. Sign in with Apple
NIE jest wymagane. Wymóg (4.8) dotyczy aplikacji z logowaniem przez
konto trzecie (Google, Facebook…). Booksero loguje wyłącznie numerem
telefonu i kodem SMS — Apple wprost wyłącza taki przypadek. Nic nie robimy.

### 3. Ankieta „App Privacy" w App Store Connect (musi zgadzać się z polityką)
Odpowiedzi do zaznaczenia:
- Do we collect data? **Yes**.
- **Contact Info**: Name, Email Address (optional), Phone Number —
  linked to user, NOT used for tracking; purpose: App Functionality.
- **Identifiers**: User ID (identyfikator kartoteki), Device ID (token
  push) — linked to user, not tracking; App Functionality.
- **User Content**: Other User Content (rezerwacje, historia wizyt,
  punkty) — linked to user, not tracking; App Functionality.
- **Usage Data**: NIE (brak analityki, brak SDK reklamowych).
- **Location**: NIE. **Purchases**: NIE. **Diagnostics**: NIE.
- Tracking (ATT): **No**, aplikacja nie śledzi użytkowników.
- Privacy Policy URL: `https://app.booksero.com/polityka-prywatnosci`
  (przed wysyłką: wersja EN tej strony — `/privacy` — musi mieć treść po
  angielsku, dziś oba adresy oddają polski tekst).
Uwaga: Firebase Messaging w opakowaniu iOS nie jest skonfigurowany (brak
własnego `GoogleService-Info.plist`), więc nie deklarujemy danych Firebase.
Jeśli włączymy push natywny — dopisać „Device ID" w Firebase i sprawdzić
politykę Firebase.
