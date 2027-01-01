/* ---------------------------------------------------------------
   obchody.js – pozná stejný obchod i s jinou pobočkou („LIDL PRAHA 4“
   a „Lidl dekuje“ mají stejný klíč). Používá se pro přehledy, hlídač
   a pro naučené kategorie.
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  function bezDiakritiky(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  var SUM = ('platba kartou platba karta nakup dekujeme dekuje za cz sk com www s r o sro a s as spol ' +
    'praha brno ostrava plzen olomouc liberec pardubice hradec kralove ceske budejovice zlin jihlava ' +
    'cr cze czech republic eur czk usd card payment purchase transfer prevod na z ucet uctu ' +
    'trvaly prikaz inkaso sipo odchozi prichozi uhrada pos terminal the and of').split(' ');
  var SUM_MAPA = {};
  SUM.forEach(function (s) { SUM_MAPA[s] = true; });

  /** Krátký klíč, podle kterého se pozná stejný obchod i s jinou pobočkou. */
  function klic(p) {
    var t = bezDiakritiky(p.nazev || p.popis || '')
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter(function (s) { return s.length >= 2 && !SUM_MAPA[s] && !/^\d+$/.test(s); });
    return t.slice(0, 2).join(' ');
  }

  global.FObchody = { klic: klic, bezDiakritiky: bezDiakritiky };
})(window);
