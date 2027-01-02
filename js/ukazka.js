/* ---------------------------------------------------------------
   ukazka.js – vymyšlená data pro předvádění appky.
   Skutečná data zůstanou stranou a dokud ukázka běží, nic se neukládá
   (viz zapniUkazku v data.js). Všechno tady je smyšlené.
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  var D = global.FData;
  var bezi = false;      // přežije zamčení, ne zavření appky

  /** Náhoda se stálým začátkem, ať ukázka vypadá pokaždé stejně. */
  function nahoda(seminko) {
    var a = seminko >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // [obchod, kategorie, od, do, kolikrát za měsíc]
  var NAKUPY = [
    ['Lidl', 'k-potraviny', 320, 980, 5], ['Albert', 'k-potraviny', 140, 620, 4], ['Kaufland', 'k-potraviny', 480, 1250, 1],
    ['Kavárna Místo', 'k-restaurace', 75, 190, 4], ['Bistro U Mostu', 'k-restaurace', 165, 320, 5],
    ['Shell', 'k-auto', 900, 1350, 2], ['DM drogerie', 'k-domacnost', 120, 480, 1], ['České dráhy', 'k-doprava', 89, 340, 2],
    ['Lékárna', 'k-zdravi', 110, 420, 1], ['Cinema City', 'k-zabava', 219, 560, 1]
  ];
  // [obchod, kategorie, částka, den]
  var STALE = [
    ['Nájem', 'k-bydleni', 14500, 1], ['Netflix', 'k-zabava', 259, 3], ['ČEZ', 'k-energie', 2350, 5], ['O2', 'k-telefon', 499, 8],
    ['Fitness Aréna', 'k-sport', 890, 16], ['Spotify', 'k-zabava', 169, 20]
  ];

  function data() {
    var dnes = new Date(), dnesISO = D.dnesISO(), transakce = [], n = 0;
    function pridej(datum, castka, typ, kat, pozn, dalsi) {
      // dnešek má jen dvě drobné útraty (viz níž), ať „kolik můžu dnes“ nevyjde do mínusu
      if (datum > dnesISO || (datum === dnesISO && !(dalsi && dalsi.dnes))) return;
      transakce.push(Object.assign({ id: 'ukazka-' + (++n), datum: datum, castka: castka, typ: typ, kat: kat, ucet: 'u-karta', ucetDo: null,
        pozn: pozn, imp: 'ukazka:' + n, vytvoreno: n }, dalsi || {}));
    }
    function den(r, m, d) { return D.naISO(new Date(r, m, Math.min(d, new Date(r, m + 1, 0).getDate()))); }
    function pred(dni) { return D.naISO(new Date(dnes.getFullYear(), dnes.getMonth(), dnes.getDate() - dni)); }

    for (var i = 14; i >= 0; i--) {
      var z = new Date(dnes.getFullYear(), dnes.getMonth() - i, 1), r = z.getFullYear(), m = z.getMonth();
      var h = nahoda(r * 12 + m), dnu = new Date(r, m + 1, 0).getDate();
      STALE.forEach(function (s) {
        // Netflix nedávno zdražil, ať je vidět upozornění
        var novaCena = s[0] === 'Netflix' && i === (dnes.getDate() > s[3] ? 0 : 1);
        pridej(den(r, m, s[3]), novaCena ? 299 : s[2], 'vydaj', s[1], s[0]);
      });
      NAKUPY.forEach(function (k) {
        for (var j = 0; j < k[4]; j++) {
          pridej(den(r, m, 1 + Math.floor((j + h()) * dnu / k[4])), Math.round(k[2] + h() * (k[3] - k[2])), 'vydaj', k[1], k[0]);
        }
      });
      pridej(den(r, m, 12), 42500, 'prijem', 'p-vyplata', 'Výplata');
      pridej(den(r, m, 13), 4000, 'prevod', null, 'Spoření', { ucetDo: 'u-sporici' });
      pridej(den(r, m, 14), 2500, 'prevod', null, 'Akcie', { ucetDo: 'u-akcie' });
      if (m % 3 === 0) pridej(den(r, m, 18), Math.round(700 + h() * 1400), 'vydaj', 'k-obleceni', 'Zara');
      if (m === 11) pridej(den(r, m, 15), 3200, 'vydaj', 'k-darky', 'Knihy a hračky');
      if (m === 7) {
        [['Booking', 'k-cestovani', 7800, 2], ['Dálniční známka', 'k-auto', 640, 3], ['Konoba Mare', 'k-restaurace', 1450, 5],
          ['Plodine', 'k-potraviny', 980, 6], ['Lodní výlet', 'k-zabava', 1600, 8]].forEach(function (v) {
          pridej(den(r, m, v[3]), v[2], 'vydaj', v[1], v[0], { stitek: 'Chorvatsko ' + r });
        });
      }
    }
    // čerstvé věci, aby bylo co ukázat i první den v měsíci
    pridej(pred(1), 389, 'vydaj', 'k-restaurace', 'Wolt');
    pridej(pred(2), 389, 'vydaj', 'k-restaurace', 'Wolt');
    pridej(pred(4), 2140, 'vydaj', 'k-elektronika', 'Alza', { polozky: [
      { nazev: 'Sluchátka', castka: 1290, kat: 'k-elektronika' }, { nazev: 'Dárek pro mámu', castka: 850, kat: 'k-darky' }] });
    pridej(pred(6), 1840, 'vydaj', 'k-restaurace', 'Restaurace Na Růžku', { dluzi: { kdo: 'Petr', castka: 920 } });
    pridej(dnesISO, 65, 'vydaj', 'k-restaurace', 'Káva', { imp: null, dnes: true });
    pridej(dnesISO, 248, 'vydaj', 'k-potraviny', 'Albert', { dnes: true });

    var s = D.stav(), zacatek = D.naISO(new Date(dnes.getFullYear(), dnes.getMonth() - 14, 1));
    return {
      transakce: transakce,
      ucty: [
        { id: 'u-karta', nazev: 'Běžný účet', ikona: 'karta', pocatek: 32000, barva: 1 },
        { id: 'u-sporici', nazev: 'Spořicí účet', ikona: 'sporeni', pocatek: 24000, barva: 3 },
        { id: 'u-hotovost', nazev: 'Hotovost', ikona: 'hotovost', pocatek: 1800, barva: 4 },
        { id: 'u-akcie', nazev: 'Akcie', ikona: 'banka', pocatek: 60000, barva: 7, investice: true, jenOdhad: true, od: zacatek, odCas: 0,
          hodnoty: [] }
      ],
      rozpocty: { 'k-potraviny': 7500, 'k-restaurace': 3500, 'k-zabava': 1500 },
      cile: [
        { id: 'c-rezerva', druh: '', nazev: 'Železná rezerva', cil: 120000, mam: 0, ucet: 'u-sporici', barva: 3,
          termin: D.naISO(new Date(dnes.getFullYear(), dnes.getMonth() + 10, 1)) },
        { id: 'c-kolo', druh: '', nazev: 'Nové kolo', cil: 25000, mam: 14000, ucet: null, barva: 2,
          termin: D.naISO(new Date(dnes.getFullYear(), dnes.getMonth() + 5, 1)) }
      ],
      dluhy: [{ id: 'd-ukazka', kdo: 'Klára', castka: -350, pozn: 'Lístky do kina', datum: pred(9) }],
      pravidla: {},
      nastaveni: { mena: 'Kč', tema: s.nastaveni.tema, mesicniLimit: 42000, vytvoreno: dnesISO, posledniZaloha: dnesISO, zamekNabidnut: true,
        zamekPo: s.nastaveni.zamekPo, karty: { 'karta-predplatne': true, 'karta-obchody': true } }
    };
  }

  function ukazPruh() {
    document.body.classList.toggle('ukazka', D.jeUkazka());
    document.getElementById('pruh-ukazky').hidden = !D.jeUkazka();
  }

  global.FUkazka = {
    zapni: function () { bezi = true; D.zapniUkazku(data()); ukazPruh(); },
    vypni: function () { bezi = false; D.vypniUkazku(); ukazPruh(); },
    /** Po odemčení: ukázka se vrátí, ať při předvádění nevyskočí skutečná data. */
    obnov: function () { if (bezi && !D.jeUkazka()) D.zapniUkazku(data()); ukazPruh(); }
  };
})(window);
