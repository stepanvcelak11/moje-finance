// Z připraveného JSONu s platbami vyrobí odkaz do aplikace.
// Použití:  node nastroje/davka.mjs /cesta/mimo/repozitar/platby.json
// Formát popisuje nastroje/POSTA.md.
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import '../js/posta.js';

const ADRESA = 'https://stepanvcelak11.github.io/moje-finance/';
const davka = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const r = globalThis.FPosta.over(davka);
const KAT = /^(k|p)-[a-z]+$/;
const spatneKat = r.pohyby.flatMap((p) => [p.typ === 'prevod' ? 'k-x' : p.kat, ...p.polozky.map((x) => x.kat)])
  .filter((k) => !KAT.test(k));
if (r.vadne || spatneKat.length) {
  console.error(`CHYBA: vadných řádků ${r.vadne}, neplatné kategorie: ${spatneKat.join(', ') || 'žádné'}`);
  process.exit(1);
}
const soucet = (typ) => r.pohyby.filter((p) => p.typ === typ).reduce((a, p) => a + p.suma, 0).toFixed(2);
console.log(`plateb: ${r.pohyby.length}, výdaje: ${soucet('vydaj')}, příjmy: ${soucet('prijem')}, převody: ${soucet('prevod')}`);
console.log(ADRESA + '#davka=z.' + deflateRawSync(JSON.stringify(davka), { level: 9 }).toString('base64url'));
