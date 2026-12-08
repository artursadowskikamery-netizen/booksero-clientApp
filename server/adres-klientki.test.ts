// Publikacja 207 (PLAN 1518): adres klientki dla panelu. Uruchamianie: `npm test` (node:test przez tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "net";
import {
  adresKlientki, analizaLancucha, lancuchAdresow, naglowkiAdresuKlientki, naglowkiZKontekstu, raportAdresu,
  sekretBff, srodekAdresuKlientki, wKontekscie, NAGLOWEK_IP_KLIENTKI, NAGLOWEK_KLUCZA_BFF,
} from "./adres-klientki";
import { bookseroGet, bookseroPost } from "./booksero";

const FRONT = "34.111.179.208";
const SEKRET = "x".repeat(32);
const ENV = { ADRES_FRONTOWY_PROXY: FRONT, BFF_IP_SEKRET: SEKRET };
// Łańcuch z pomiaru panelu (7.12): klient, adres frontowy, pośrednik Google, przeskok hostingu.
const XFF = `203.0.113.7, ${FRONT}, 35.191.10.20, 34.79.193.52`;
const zadanie = (xff: string | undefined, gniazdo = "127.0.0.1") =>
  ({ headers: xff === undefined ? {} : { "x-forwarded-for": xff }, socket: { remoteAddress: gniazdo } }) as any;

test("łańcuch = gniazdo + X-Forwarded-For od prawej", () => {
  assert.deepEqual(lancuchAdresow(zadanie("1.1.1.1, 2.2.2.2")), ["127.0.0.1", "2.2.2.2", "1.1.1.1"]);
});

test("adres klientki = adres tuż przed adresem frontowym", () => {
  assert.equal(adresKlientki(zadanie(XFF), ENV), "203.0.113.7");
});

test("podrobiony X-Forwarded-For (fałszywy adres i kopia adresu frontowego) nic nie daje", () => {
  const podrobiony = `6.6.6.6, ${FRONT}, ${XFF}`;
  assert.equal(adresKlientki(zadanie(podrobiony), ENV), "203.0.113.7");
  assert.equal(adresKlientki(zadanie(`6.6.6.6, ${XFF}`), ENV), "203.0.113.7");
});

test("bez ADRES_FRONTOWY_PROXY albo bez wzorca — adres nieznany", () => {
  assert.equal(adresKlientki(zadanie(XFF), { BFF_IP_SEKRET: SEKRET }), null);
  assert.equal(adresKlientki(zadanie("203.0.113.7, 35.191.10.20, 34.79.193.52"), ENV), null); // brak adresu frontowego
  assert.equal(adresKlientki(zadanie(XFF, "8.8.8.8"), ENV), null); // gniazdo spoza sieci wewnętrznej
  assert.equal(adresKlientki(zadanie(`${FRONT}, 35.191.10.20, 34.79.193.52`), ENV), null); // frontowy na końcu
  assert.equal(adresKlientki(zadanie(undefined), ENV), null);
});

test("dwa nieznane przeskoki przed adresem frontowym urywają wzorzec", () => {
  const a = analizaLancucha(["10.0.0.1", "34.79.193.52", "9.9.9.9", FRONT, "203.0.113.7"], [FRONT], () => false);
  assert.equal(a.klient, null);
});

test("sekret: ≥ 32 znaki po obcięciu spacji, inaczej brak", () => {
  assert.equal(sekretBff({ BFF_IP_SEKRET: ` ${SEKRET}\n` }), SEKRET);
  assert.equal(sekretBff({ BFF_IP_SEKRET: "krótki" }), null);
  assert.equal(sekretBff({}), null);
});

test("nagłówki — oba albo żaden", () => {
  assert.deepEqual(naglowkiAdresuKlientki("203.0.113.7", ENV), { [NAGLOWEK_IP_KLIENTKI]: "203.0.113.7", [NAGLOWEK_KLUCZA_BFF]: SEKRET });
  assert.deepEqual(naglowkiAdresuKlientki("203.0.113.7", { BFF_IP_SEKRET: "krótki" }), {});
  assert.deepEqual(naglowkiAdresuKlientki(null, ENV), {});
  assert.deepEqual(naglowkiAdresuKlientki("nie-adres", ENV), {});
});

test("kontekst: nagłówki tylko w żądaniu z adresem", () => {
  assert.deepEqual(naglowkiZKontekstu(ENV), {});
  assert.deepEqual(wKontekscie("203.0.113.7", () => naglowkiZKontekstu(ENV)), {
    [NAGLOWEK_IP_KLIENTKI]: "203.0.113.7", [NAGLOWEK_KLUCZA_BFF]: SEKRET,
  });
});

test("raport pomiaru: role, wykryty adres frontowy, sekret tylko jako tak/nie", () => {
  const przed = raportAdresu(zadanie(XFF), { BFF_IP_SEKRET: SEKRET });
  assert.equal(przed.tryb, "wyłączony (brak ADRES_FRONTOWY_PROXY)");
  assert.equal(przed.wykrytyAdresFrontowy, FRONT);
  assert.equal(przed.adresWysylanyDoPanelu, null);
  assert.deepEqual(przed.lancuch.map((x) => x.rola), ["gniazdo", "przeskok hostingu", "pośrednik (zakres zaufany)", "adres frontowy", "klient"]);
  const po = raportAdresu(zadanie(XFF), ENV);
  assert.equal(po.tryb, "włączony");
  assert.equal(po.adresKlientki, "203.0.113.7");
  assert.equal(po.adresWysylanyDoPanelu, "203.0.113.7");
  assert.equal(po.sekretUstawiony, true);
  assert.ok(!JSON.stringify(po).includes(SEKRET));
});

test("każde wywołanie panelu z trasy niesie oba nagłówki (Express + bookseroFetch)", async () => {
  const stary = { ...process.env };
  const staryFetch = globalThis.fetch;
  const widziane: Record<string, string>[] = [];
  Object.assign(process.env, ENV);
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    widziane.push({ ...(init?.headers as Record<string, string>) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;
  const app = express();
  app.use(express.json());
  app.use(srodekAdresuKlientki());
  app.post("/t", async (req, res) => {
    await bookseroGet("/api/public/a");
    await new Promise((r) => setTimeout(r, 5)); // kontekst przeżywa await i timer
    await bookseroPost("/api/public/b", req.body);
    res.json({ ok: true });
  });
  const serwer = app.listen(0);
  try {
    const port = (serwer.address() as AddressInfo).port;
    await staryFetch(`http://127.0.0.1:${port}/t`, {
      method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": XFF }, body: JSON.stringify({ a: 1 }),
    });
    assert.equal(widziane.length, 2);
    for (const h of widziane) {
      assert.equal(h[NAGLOWEK_IP_KLIENTKI], "203.0.113.7");
      assert.equal(h[NAGLOWEK_KLUCZA_BFF], SEKRET);
    }
    widziane.length = 0;
    await bookseroGet("/api/public/poza-zadaniem");
    assert.equal(widziane[0][NAGLOWEK_IP_KLIENTKI], undefined);
  } finally {
    serwer.close();
    globalThis.fetch = staryFetch;
    for (const k of Object.keys(ENV)) if (!(k in stary)) delete process.env[k];
  }
});
