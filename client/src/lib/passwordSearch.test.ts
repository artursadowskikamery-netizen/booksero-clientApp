import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizujWpis, wartoSzukac, decyzjaWyszukiwania } from "./passwordSearch";

const s = (salonId: string, name: string, tenantId = "t1") => ({
  tenantId, tenantName: "VIVIEstetic", salonId, name, city: "Żory", logo: null,
});

test("normalizacja jak w panelu: wielkość liter, polskie znaki i spacje bez znaczenia", () => {
  assert.equal(normalizujWpis("VIVIMassage Żory"), "vivimassagezory");
  assert.equal(normalizujWpis("  Vivi-Estetic Pniówek "), "viviesteticpniowek");
});

test("minimum 4 znaki po normalizacji", () => {
  assert.equal(wartoSzukac("viv"), false);
  assert.equal(wartoSzukac("v i v"), false);
  assert.equal(wartoSzukac("vivi"), true);
  assert.equal(wartoSzukac("Żory"), true);
});

test("brak wyników → nic (zostaje „Nie znaleziono”)", () => {
  assert.deepEqual(decyzjaWyszukiwania([]), { kind: "none" });
  assert.deepEqual(decyzjaWyszukiwania(null), { kind: "none" });
  assert.deepEqual(decyzjaWyszukiwania(undefined), { kind: "none" });
});

test("jedna lokalizacja → otwórz od razu", () => {
  const d = decyzjaWyszukiwania([s("a", "VIVIMassage Żory")]);
  assert.equal(d.kind, "open");
});

test("kilka lokalizacji (także z różnych firm) → lista, bez duplikatów", () => {
  const d = decyzjaWyszukiwania([
    s("a", "VIVIMassage Żory"),
    s("b", "VIVIMassage Pniówek"),
    s("a", "VIVIMassage Żory"),
    s("c", "VIVIEstetic Pniówek", "t2"),
  ]);
  assert.equal(d.kind, "pick");
  if (d.kind === "pick") assert.deepEqual(d.salons.map((x) => x.salonId), ["a", "b", "c"]);
});

test("dwa wpisy tego samego salonu (np. dwa hasła) → jeden salon → otwórz", () => {
  const d = decyzjaWyszukiwania([s("a", "VIVIMassage Żory"), s("a", "VIVIMassage Żory")]);
  assert.equal(d.kind, "open");
});

test("niepełne wiersze są pomijane", () => {
  const d = decyzjaWyszukiwania([{ ...s("a", "X"), salonId: "" }, s("b", "Y")]);
  assert.equal(d.kind, "open");
});
