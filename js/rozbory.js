/* ---------------------------------------------------------------
   rozbory.js – co appka sama vyčte z dat: hlídač neobvyklých plateb,
   výhled do výplaty, štítky, kdo komu dluží. Jen výpočty, bez obrazovky.
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  var D = global.FData, DEN = 86400000;

  function median(pole) {
    var s = pole.slice().sort(function (a, b) { return a - b; }), n = s.length;
    return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0;
  }
  function predDny(n) { var d = new Date(); d.setDate(d.getDate() - n); return D.naISO(d); }
  function dni(a, b) { return Math.round((D.zISO(b) - D.zISO(a)) / DEN); }

  /** Pravidelné platby doplněné o poslední dvě částky, ať je vidět zdražení. */
  function pravidelne() {
    return D.pravidelnePlatby().map(function (p) {
      var t = D.stav().transakce.filter(function (x) { return x.typ === 'vydaj' && D.klicObchodu(x) === p.klic; })
        .sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
      p.posledni = t[t.length - 1]; p.predposledni = t[t.length - 2] || null; p.prvni = t[0];
      p.zRucnich = t.some(function (x) { return x.zdroj; });
      return p;
    });
  }

  /** Na co se vyplatí podívat. Každé upozornění má stálé `id`, podle kterého jde skrýt. */
  function hlidac() {
    var s = D.stav(), od = predDny(35), skryte = s.nastaveni.hlidacSkryto || {}, v = [], skupiny = {};
    s.transakce.forEach(function (t) {
      var k = t.typ === 'vydaj' && D.klicObchodu(t);
      if (k) (skupiny[k] = skupiny[k] || []).push(t);
    });
    Object.keys(skupiny).forEach(function (k) {
      var vse = skupiny[k];
      // stejná částka právě dvakrát za celou historii a hned po sobě; jízdenky a obědy se opakují častěji
      var podleCastky = {};
      vse.forEach(function (t) { if (t.imp && t.castka >= 200) (podleCastky[t.castka] = podleCastky[t.castka] || []).push(t); });
      Object.keys(podleCastky).forEach(function (c) {
        var p = podleCastky[c].sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
        if (p.length === 2 && p[1].datum >= od && dni(p[0].datum, p[1].datum) <= 2) v.push({ id: 'dvakrat:' + p[1].id, druh: 'dvakrat', t: p[1], t2: p[0] });
      });
      vse.forEach(function (t) {
        if (t.datum < od) return;
        var jine = vse.filter(function (x) { return x !== t; }).map(function (x) { return x.castka; });
        var m = median(jine);
        if (jine.length >= 4 && t.castka > m * 3 && t.castka > m + 500) v.push({ id: 'moc:' + t.id, druh: 'moc', t: t, obvykle: m });
      });
    });
    var zacatek = s.transakce.reduce(function (a, t) { return t.datum < a ? t.datum : a; }, '9999');
    pravidelne().forEach(function (p) {
      if (p.zRucnich || p.posledni.datum < od) return;
      var rozdil = p.predposledni ? p.posledni.castka - p.predposledni.castka : 0;
      if (rozdil >= 5 && rozdil > p.predposledni.castka * 0.03) v.push({ id: 'zdrazeni:' + p.posledni.id, druh: 'zdrazeni', p: p, rozdil: rozdil });
      // „nová“ jen když appka zná i dobu předtím
      if (p.mesicu === 2 && dni(zacatek, p.prvni.datum) > 40) v.push({ id: 'nova:' + p.klic, druh: 'nova', p: p });
    });
    var poradi = ['dvakrat', 'moc', 'zdrazeni', 'nova'];
    function kdy(x) { return (x.t || x.p.posledni).datum; }
    return v.filter(function (x) { return !skryte[x.id]; }).sort(function (a, b) {
      return poradi.indexOf(a.druh) - poradi.indexOf(b.druh) || (kdy(a) < kdy(b) ? 1 : -1);
    });
  }

  /** Nejbližší výplata podle posledních měsíců, nebo null. */
  function pristiVyplata() {
    var od = predDny(130), mesice = {}, dny = [];
    D.stav().transakce.forEach(function (t) {
      if (t.typ !== 'prijem' || t.kat !== 'p-vyplata' || t.datum < od) return;
      if (mesice[t.datum.slice(0, 7)]) return;
      mesice[t.datum.slice(0, 7)] = true; dny.push(+t.datum.slice(8));
    });
    if (dny.length < 2) return null;
    var den = Math.round(median(dny)), d = new Date();
    for (var i = 0; i < 3; i++) {
      var m = new Date(d.getFullYear(), d.getMonth() + i, 1), posl = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      var iso = D.naISO(new Date(m.getFullYear(), m.getMonth(), Math.min(den, posl)));
      if (iso > D.dnesISO() && !mesice[iso.slice(0, 7)]) return iso;
    }
    return null;
  }

  /** Co ještě přijde do výplaty (nebo do konce měsíce) a kolik pak zůstane na běžných účtech. */
  function vyhled() {
    var d = new Date(), dnes = D.dnesISO(), vyplata = pristiVyplata();
    var konec = vyplata || D.naISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    var platby = pravidelne().filter(function (p) {
      return !p.zRucnich && p.dalsi >= predDny(5) && p.dalsi <= konec;
    }).map(function (p) { return { nazev: p.nazev, castka: p.posledni.castka, datum: p.dalsi < dnes ? dnes : p.dalsi }; });
    D.stav().pravidelne.forEach(function (p) {
      if (p.typ !== 'vydaj') return;
      for (var i = 0; i < 2; i++) {
        var m = new Date(d.getFullYear(), d.getMonth() + i, 1), posl = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
        var iso = D.naISO(new Date(m.getFullYear(), m.getMonth(), Math.min(p.den || 1, posl)));
        if (iso > dnes && iso <= konec && (!p.od || p.od <= iso.slice(0, 7))) {
          platby.push({ nazev: p.nazev || p.pozn || D.kategorie(p.kat).nazev, castka: p.castka, datum: iso });
        }
      }
    });
    platby.sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
    var soucet = platby.reduce(function (a, p) { return a + p.castka; }, 0);
    var zustatek = D.bezneUcty().filter(function (u) { return u.ikona !== 'sporeni'; })
      .reduce(function (a, u) { return a + D.zustatekUctu(u.id); }, 0);
    return { vyplata: vyplata, konec: konec, dni: Math.max(1, dni(dnes, konec)), platby: platby, soucet: soucet, zustatek: zustatek, zbude: zustatek - soucet };
  }

  /* ---------- štítky ---------- */

  function stitky() {
    var m = {};
    D.stav().transakce.forEach(function (t) {
      if (!t.stitek) return;
      var z = m[t.stitek] || (m[t.stitek] = { nazev: t.stitek, vydaje: 0, pocet: 0, od: t.datum, do: t.datum });
      if (t.typ === 'vydaj') z.vydaje += t.castka;
      if (t.typ === 'prijem') z.vydaje -= t.castka;      // vratka nebo příspěvek od ostatních
      z.pocet++;
      if (t.datum < z.od) z.od = t.datum;
      if (t.datum > z.do) z.do = t.datum;
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return a.do < b.do ? 1 : -1; });
  }

  /* ---------- kdo komu dluží: + dluží mně, − dlužím já ---------- */

  function dluhy() {
    var m = {}, s = D.stav();
    function pridej(kdo, zaznam) {
      var k = kdo.toLowerCase(), z = m[k] || (m[k] = { kdo: kdo, soucet: 0, zaznamy: [] });
      z.soucet += zaznam.castka; z.zaznamy.push(zaznam);
    }
    s.transakce.forEach(function (t) {
      if (t.typ === 'vydaj' && t.dluzi && !t.dluzi.vraceno) {
        pridej(t.dluzi.kdo, { zdroj: t.dluzi, castka: t.dluzi.castka, datum: t.datum, popis: t.pozn ? D.hezkyNazev(t.pozn) : D.kategorie(t.kat).nazev });
      }
    });
    s.dluhy.forEach(function (d) {
      if (!d.vraceno) pridej(d.kdo, { zdroj: d, castka: d.castka, datum: d.datum, popis: d.pozn || 'Půjčka' });
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return Math.abs(b.soucet) - Math.abs(a.soucet); });
  }

  global.FRozbory = { pravidelne: pravidelne, hlidac: hlidac, pristiVyplata: pristiVyplata, vyhled: vyhled, stitky: stitky, dluhy: dluhy };
})(window);
