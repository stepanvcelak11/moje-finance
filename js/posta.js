/* ---------------------------------------------------------------
   posta.js – dávka plateb z bankovních e-mailů

   Dávku připraví Claude (viz nastroje/POSTA.md) a pošle ji jako odkaz
   …/moje-finance/#davka=z.XXXX. Část za # prohlížeč serveru neposílá,
   takže platby dorazí jen do telefonu.

   Odkaz může vyrobit kdokoli, proto se tu všechno kontroluje a nic se
   nezapíše bez potvrzení.
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  var VZOR = /davka=([zj])\.([A-Za-z0-9_-]+)/;
  var MAX_ZNAKU = 2000000, MAX_PLATEB = 2000;

  function jeDavka(text) { return VZOR.test(String(text || '')); }

  function naBajty(b64) {
    var s = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
    var b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }

  /** Rozbalí po kusech a u nesmyslně velkého obsahu přestane. */
  function rozbal(bajty) {
    if (!global.DecompressionStream) {
      return Promise.reject(new Error('Tenhle prohlížeč je na odkaz moc starý. Aktualizujte ho prosím.'));
    }
    var ctecka = new Blob([bajty]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    var dek = new TextDecoder(), text = '';
    return (function dal() {
      return ctecka.read().then(function (r) {
        if (r.done) return text + dek.decode();
        text += dek.decode(r.value, { stream: true });
        if (text.length > MAX_ZNAKU) { ctecka.cancel(); throw new Error('Dávka je příliš velká.'); }
        return dal();
      });
    })();
  }

  function retezec(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }
  function koruny(v) { var n = Math.round(Number(v) * 100) / 100; return isFinite(n) ? n : 0; }

  function platneDatum(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }

  /** Ověří dávku a převede ji na pohyby. Vadné řádky vynechá a spočítá. */
  function over(d) {
    if (!d || d.v !== 1 || !Array.isArray(d.p)) throw new Error('V odkazu nejsou platby.');
    if (d.p.length > MAX_PLATEB) throw new Error('Dávka je příliš velká.');
    var vadne = 0, pohyby = [], videno = {};
    d.p.forEach(function (x) {
      var c = koruny(x && x.c), id = retezec(x && x.id, 80);
      if (!x || !c || !id || videno[id] || !platneDatum(x.d)) { vadne++; return; }
      videno[id] = true;
      var suma = Math.abs(c);
      var polozky = (Array.isArray(x.pol) ? x.pol : []).map(function (p) {
        return { nazev: retezec(p && p.n, 80), castka: koruny(p && p.c), kat: retezec(p && p.k, 40) };
      }).filter(function (p) { return p.castka > 0; });
      // položky musí dát dohromady celou platbu; co chybí, je doprava a podobně
      var chybi = koruny(suma - polozky.reduce(function (a, p) { return a + p.castka; }, 0));
      if (chybi < -0.01) polozky = [];
      else if (polozky.length && chybi > 0.01) polozky.push({ nazev: 'Doprava a ostatní', castka: chybi, kat: 'k-poplatky' });
      pohyby.push({
        datum: x.d, typ: x.na ? 'prevod' : (c < 0 ? 'vydaj' : 'prijem'), suma: suma,
        popis: retezec(x.n, 80) || 'Platba', kat: retezec(x.k, 40),
        ucet: retezec(x.u, 30) || 'banka', na: retezec(x.na, 40) || null,
        jiste: !!x.j, polozky: polozky, otisk: 'mail:' + id
      });
    });
    if (!pohyby.length) throw new Error('V odkazu nejsou žádné platné platby.');
    return { od: platneDatum(d.od) ? d.od : null, do: platneDatum(d.do) ? d.do : null, pohyby: pohyby, vadne: vadne };
  }

  function precti(text) {
    var m = VZOR.exec(String(text || ''));
    if (!m) return Promise.reject(new Error('Tohle není odkaz s platbami.'));
    return Promise.resolve().then(function () {
      var b = naBajty(m[2]);
      return m[1] === 'z' ? rozbal(b) : new TextDecoder().decode(b);
    }).then(function (t) { return over(JSON.parse(t)); })
      .catch(function (e) {
        // hlášky prohlížeče jsou anglicky a nic neřeknou
        throw /^(Tenhle|Dávka|V odkazu)/.test(e.message) ? e : new Error('Odkaz je neúplný. Zkopírujte ho prosím celý.');
      });
  }

  global.FPosta = { jeDavka: jeDavka, precti: precti, over: over };
})(typeof window !== 'undefined' ? window : globalThis);
