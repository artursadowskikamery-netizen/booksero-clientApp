// Publikacja 207: `proxy-addr` (zależność Expressa) nie ma paczki typów — tylko to, czego używa server/adres-klientki.ts
// (tak samo jak server/proxy-addr.d.ts w repo panelu).
declare module "proxy-addr" {
  const proxyaddr: { compile: (lista: readonly string[]) => (adres: string, i: number) => boolean };
  export default proxyaddr;
}
