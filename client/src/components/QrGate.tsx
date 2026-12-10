import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { api } from "../lib/api";
import { APP_STORE_URL, GOOGLE_PLAY_URL, isAppleMobile, isStandalone, isStoreApp, platform } from "../lib/push";
import { qrDecision, qrTarget, withoutQr, type QrDecision } from "../lib/qrEntry";

// Bramka kodu QR z „Zaproś klientki” (PLAN 1703, opis w lib/qrEntry.ts).
// Decyzja zapada RAZ, przy pierwszym rysowaniu — po zdjęciu `qr=1` z adresu
// (aplikacja) albo po „Otwórz w przeglądarce” (komputer) adres jest już bez
// parametru, więc nie ma pętli.
function decyzjaTeraz(): QrDecision {
  try {
    return qrDecision({
      pathname: window.location.pathname,
      search: window.location.search,
      inApp: isStoreApp() || isStandalone(),
      appleMobile: isAppleMobile(),
      android: platform() === "android",
    });
  } catch {
    return "none";
  }
}

export default function QrGate({ children }: { children: ReactNode }) {
  const [decyzja] = useState<QrDecision>(() => {
    const d = decyzjaTeraz();
    // W aplikacji zdejmujemy `qr=1` przed narysowaniem tras — w pasku adresu
    // i w historii zostaje zwykły adres lokalizacji.
    if (d === "app") {
      try {
        const { pathname, search, hash } = window.location;
        window.history.replaceState(window.history.state, "", withoutQr(pathname, search, hash));
      } catch {
        /* bez history — lokalizacja i tak się pokaże */
      }
    }
    return d;
  });

  useEffect(() => {
    if (decyzja === "appstore") window.location.replace(APP_STORE_URL);
    if (decyzja === "play") window.location.replace(GOOGLE_PLAY_URL);
  }, [decyzja]);

  if (decyzja === "appstore" || decyzja === "play") return <Przekierowanie />;
  if (decyzja === "desktop") return <QrDownload />;
  return <>{children}</>;
}

function Przekierowanie() {
  const { t } = useTranslation();
  return <div className="p-6 text-muted">{t("qrApp.redirect")}</div>;
}

// Komputer (adres z kodu otwarty nie na telefonie, np. skopiowany z panelu):
// oba sklepy, prośba o ponowne zeskanowanie po instalacji i droga do wersji webowej.
function QrDownload() {
  const { t } = useTranslation();
  const { pathname, search, hash } = window.location;
  const cel = qrTarget(pathname);
  const salonQ = useQuery({
    queryKey: ["salon", cel?.id],
    queryFn: () => api.salon(cel!.id),
    enabled: cel?.kind === "salon",
  });
  const tenantQ = useQuery({
    queryKey: ["tenant", cel?.id],
    queryFn: () => api.tenant(cel!.id),
    enabled: cel?.kind === "tenant",
  });
  const nazwa = cel?.kind === "salon" ? salonQ.data?.salon?.name : tenantQ.data?.name;
  const miasto = cel?.kind === "salon" ? salonQ.data?.salon?.city : null;
  const btn = "rounded-xl bg-brand text-white text-sm font-bold px-5 py-3 text-center";

  return (
    <div className="max-w-md mx-auto min-h-screen p-6 flex flex-col justify-center">
      <div className="w-12 h-12 rounded-2xl bg-surface-2 grid place-items-center mb-4">
        <Download size={22} className="text-brand" />
      </div>
      <h1 className="text-2xl font-extrabold">{t("qrApp.title")}</h1>
      {nazwa && (
        <div className="mt-2 text-lg font-bold">
          {nazwa}
          {miasto && <span className="text-muted font-normal"> · {miasto}</span>}
        </div>
      )}
      <div className="mt-6 flex flex-col gap-3">
        <a className={btn} href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">
          {t("install.appStore")}
        </a>
        <a className={btn} href={GOOGLE_PLAY_URL} target="_blank" rel="noopener noreferrer">
          {t("install.googlePlay")}
        </a>
      </div>
      <p className="mt-6 text-sm text-ink-2">{t("qrApp.scanAgain")}</p>
      <a className="mt-6 text-xs text-muted underline" href={withoutQr(pathname, search, hash)}>
        {t("qrApp.openBrowser")}
      </a>
    </div>
  );
}
