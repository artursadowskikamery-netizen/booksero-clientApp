import { useTranslation } from "react-i18next";
import { pamiecTrwala } from "../lib/pamiec";
import { oknoWAplikacji } from "../lib/kontekst";
import { isStandalone, isStoreApp } from "../lib/push";

// Uczciwie PRZED wysłaniem kodu: ta przeglądarka nie zapamięta logowania albo to okno innej aplikacji z osobną pamięcią.
export default function PamiecUwaga() {
  const { t } = useTranslation();
  if (isStoreApp()) return null;
  const klucz = !pamiecTrwala() ? "auth.noMemory" : !isStandalone() && oknoWAplikacji(navigator.userAgent || "") ? "auth.inAppWindow" : null;
  if (!klucz) return null;
  return <p role="note" className="rounded-xl bg-surface-2 p-3 text-xs text-ink-2 mb-4">{t(klucz)}</p>;
}
