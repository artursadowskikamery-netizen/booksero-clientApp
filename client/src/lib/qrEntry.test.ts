import { test } from "node:test";
import assert from "node:assert/strict";
import { qrDecision, withoutQr, qrTarget, hasQrFlag } from "./qrEntry";

const env = (o: Partial<Parameters<typeof qrDecision>[0]>) => ({
  pathname: "/salon/abc",
  search: "?qr=1",
  inApp: false,
  appleMobile: false,
  android: false,
  ...o,
});

test("1. w aplikacji (powłoka iOS / TWA / standalone) — pokazujemy lokalizację, qr znika", () => {
  // Powłoka iOS ma User-Agent iPhone — mimo to aplikacja, nie App Store.
  assert.equal(qrDecision(env({ inApp: true, appleMobile: true })), "app");
  assert.equal(qrDecision(env({ inApp: true, android: true })), "app");
  assert.equal(qrDecision(env({ inApp: true, pathname: "/t/tenant-1" })), "app");
});

test("2. iPhone/iPad w przeglądarce → App Store", () => {
  assert.equal(qrDecision(env({ appleMobile: true })), "appstore");
  assert.equal(qrDecision(env({ appleMobile: true, pathname: "/t/xyz" })), "appstore");
});

test("3. Android w przeglądarce → Google Play", () => {
  assert.equal(qrDecision(env({ android: true })), "play");
});

test("4. komputer → strona z przyciskami sklepów", () => {
  assert.equal(qrDecision(env({})), "desktop");
  assert.equal(qrDecision(env({ pathname: "/t/xyz/" })), "desktop");
});

test("5. bez qr=1 — wszystko jak dziś", () => {
  assert.equal(qrDecision(env({ search: "" })), "none");
  assert.equal(qrDecision(env({ search: "?qr=0", appleMobile: true })), "none");
  assert.equal(qrDecision(env({ search: "?ref=AB12", android: true })), "none");
});

test("qr=1 tylko na adresach lokalizacji i sieci", () => {
  for (const pathname of ["/", "/svp", "/salon/abc/login", "/salon/abc/book", "/r/XYZ", "/t/x/y"]) {
    assert.equal(qrDecision(env({ pathname, appleMobile: true })), "none", pathname);
  }
});

test("bez pętli: adres po zdjęciu qr daje „none”", () => {
  const url = new URL("https://booktago.app/salon/abc?qr=1&ref=AB12#x");
  const czysty = withoutQr(url.pathname, url.search, url.hash);
  assert.equal(czysty, "/salon/abc?ref=AB12#x");
  const po = new URL(czysty, "https://booktago.app");
  assert.equal(hasQrFlag(po.search), false);
  assert.equal(qrDecision(env({ pathname: po.pathname, search: po.search, inApp: true })), "none");
  assert.equal(withoutQr("/t/x", "?qr=1"), "/t/x");
});

test("cel strony dla komputera", () => {
  assert.deepEqual(qrTarget("/salon/abc"), { kind: "salon", id: "abc" });
  assert.deepEqual(qrTarget("/t/ten%20ant"), { kind: "tenant", id: "ten ant" });
  assert.equal(qrTarget("/svp"), null);
});
