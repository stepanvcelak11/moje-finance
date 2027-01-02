/* ---------------------------------------------------------------
   data.js – uložení a výpočty
   Vše žije v localStorage prohlížeče, nic se nikam neposílá.
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  var KLIC = 'moje-finance-v1';        // nešifrovaná data (zámek vypnutý)
  var TREZOR = 'moje-finance-trezor-v1'; // zašifrovaná data (zámek zapnutý)
  var VERZE_DAT = 1;

  // Šifra dodaná modulem zámku: { zasifruj(text) -> Promise<string>,
  // desifruj(text) -> Promise<string> }. Když je null, ukládá se načisto.
  var sifra = null;

  /* ---------- výchozí obsah ---------- */

  var VYCHOZI_KATEGORIE = [
    // výdaje
    { id: 'k-potraviny', nazev: 'Potraviny', ikona: 'kosik', typ: 'vydaj', barva: 1 },
    { id: 'k-restaurace', nazev: 'Jídlo venku', ikona: 'restaurace', typ: 'vydaj', barva: 2 },
    { id: 'k-bydleni', nazev: 'Bydlení', ikona: 'dum', typ: 'vydaj', barva: 3 },
    { id: 'k-energie', nazev: 'Energie', ikona: 'energie', typ: 'vydaj', barva: 4 },
    { id: 'k-doprava', nazev: 'Doprava', ikona: 'autobus', typ: 'vydaj', barva: 5 },
    { id: 'k-auto', nazev: 'Auto', ikona: 'auto', typ: 'vydaj', barva: 6 },
    { id: 'k-zdravi', nazev: 'Zdraví', ikona: 'zdravi', typ: 'vydaj', barva: 7 },
    { id: 'k-zabava', nazev: 'Zábava', ikona: 'zabava', typ: 'vydaj', barva: 8 },
    { id: 'k-elektronika', nazev: 'Elektronika', ikona: 'pocitac', typ: 'vydaj', barva: 5 },
    { id: 'k-obleceni', nazev: 'Oblečení', ikona: 'obleceni', typ: 'vydaj', barva: 1 },
    { id: 'k-domacnost', nazev: 'Domácnost', ikona: 'domacnost', typ: 'vydaj', barva: 2 },
    { id: 'k-deti', nazev: 'Děti', ikona: 'deti', typ: 'vydaj', barva: 3 },
    { id: 'k-sport', nazev: 'Sport', ikona: 'sport', typ: 'vydaj', barva: 4 },
    { id: 'k-cestovani', nazev: 'Cestování', ikona: 'cestovani', typ: 'vydaj', barva: 5 },
    { id: 'k-darky', nazev: 'Dárky', ikona: 'darek', typ: 'vydaj', barva: 6 },
    { id: 'k-poplatky', nazev: 'Poplatky', ikona: 'poplatky', typ: 'vydaj', barva: 7 },
    { id: 'k-telefon', nazev: 'Telefon a net', ikona: 'telefon', typ: 'vydaj', barva: 8 },
    { id: 'k-vzdelani', nazev: 'Vzdělání', ikona: 'vzdelani', typ: 'vydaj', barva: 1 },
    { id: 'k-sporeni', nazev: 'Spoření', ikona: 'sporeni', typ: 'vydaj', barva: 3 },
    { id: 'k-jine', nazev: 'Jiné', ikona: 'jine', typ: 'vydaj', barva: 4 },
    // příjmy
    { id: 'p-vyplata', nazev: 'Výplata', ikona: 'prace', typ: 'prijem', barva: 3 },
    { id: 'p-faktura', nazev: 'Faktura', ikona: 'faktura', typ: 'prijem', barva: 1 },
    { id: 'p-brigada', nazev: 'Brigáda', ikona: 'brigada', typ: 'prijem', barva: 4 },
    { id: 'p-prodej', nazev: 'Prodej', ikona: 'prodej', typ: 'prijem', barva: 2 },
    { id: 'p-dar', nazev: 'Dar', ikona: 'darek', typ: 'prijem', barva: 5 },
    { id: 'p-vratka', nazev: 'Vratka', ikona: 'vratka', typ: 'prijem', barva: 7 },
    { id: 'p-uroky', nazev: 'Úroky', ikona: 'banka', typ: 'prijem', barva: 6 },
    { id: 'p-jine', nazev: 'Jiné', ikona: 'jine', typ: 'prijem', barva: 8 }
  ];

  var VYCHOZI_UCTY = [
    { id: 'u-hotovost', nazev: 'Hotovost', ikona: 'hotovost', pocatek: 0, barva: 4 },
    { id: 'u-karta', nazev: 'Běžný účet', ikona: 'karta', pocatek: 0, barva: 1 },
    { id: 'u-sporici', nazev: 'Spořicí účet', ikona: 'sporeni', pocatek: 0, barva: 3 }
  ];

  /** Data z dob, kdy ikony byly emoji – převod na klíče vektorových ikon. */
  var ZE_SMAJLIKU = {
    '🛒': 'kosik', '🍽️': 'restaurace', '🍽': 'restaurace', '🏠': 'dum', '💡': 'energie',
    '🚌': 'autobus', '🚗': 'auto', '💊': 'zdravi', '🎬': 'zabava', '👕': 'obleceni',
    '🧻': 'domacnost', '🧸': 'deti', '🏋️': 'sport', '🏋': 'sport', '✈️': 'cestovani',
    '✈': 'cestovani', '🎁': 'darek', '🧾': 'poplatky', '📱': 'telefon', '📚': 'vzdelani',
    '🐖': 'sporeni', '❔': 'jine', '❓': 'jine', '💼': 'prace', '🧮': 'faktura',
    '🔧': 'brigada', '📦': 'prodej', '↩️': 'vratka', '↩': 'vratka', '🏦': 'banka',
    '💵': 'hotovost', '💳': 'karta', '🏷️': 'stitek', '🏷': 'stitek', '↔️': 'prevod',
    '💰': 'penezenka', '🐷': 'sporeni', '⛽': 'palivo', '☕': 'kava', '🍺': 'pivo',
    '🍕': 'pizza', '🎮': 'hry', '🎵': 'hudba', '📷': 'foto', '✂️': 'kadernik'
  };

  function ikonaNaKlic(ikona) {
    var i = String(ikona || '');
    if (global.FIkony && global.FIkony.existuje(i)) return i;
    if (ZE_SMAJLIKU[i]) return ZE_SMAJLIKU[i];
    return 'stitek';
  }

  function vychoziStav() {
    return {
      verze: VERZE_DAT,
      transakce: [],
      kategorie: VYCHOZI_KATEGORIE.map(function (k) { return kopie(k); }),
      ucty: VYCHOZI_UCTY.map(function (u) { return kopie(u); }),
      rozpocty: {},
      cile: [],
      dluhy: [],
      pravidelne: [],
      pravidla: {},
      nastaveni: { mena: 'Kč', tema: 'auto', vytvoreno: dnesISO() }
    };
  }

  function kopie(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- datum ---------- */

  function dvojcisli(n) { return (n < 10 ? '0' : '') + n; }

  function naISO(d) {
    return d.getFullYear() + '-' + dvojcisli(d.getMonth() + 1) + '-' + dvojcisli(d.getDate());
  }

  function dnesISO() { return naISO(new Date()); }

  function zISO(s) {
    var c = String(s || '').split('-');
    return new Date(+c[0], (+c[1] || 1) - 1, +c[2] || 1);
  }

  var MESICE = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen',
    'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];
  // šestý pád – „utraceno v září“
  var MESICE_V = ['Lednu', 'Únoru', 'Březnu', 'Dubnu', 'Květnu', 'Červnu',
    'Červenci', 'Srpnu', 'Září', 'Říjnu', 'Listopadu', 'Prosinci'];
  var MESICE_KRATCE = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
  var DNY = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];

  function klicMesice(rok, mesic) { return rok + '-' + dvojcisli(mesic + 1); }

  function popisDne(iso) {
    var d = zISO(iso);
    var dnes = new Date(); dnes.setHours(0, 0, 0, 0);
    var rozdil = Math.round((d - dnes) / 86400000);
    if (rozdil === 0) return 'Dnes';
    if (rozdil === -1) return 'Včera';
    if (rozdil === 1) return 'Zítra';
    var text = d.getDate() + '. ' + MESICE[d.getMonth()].toLowerCase();
    if (d.getFullYear() !== dnes.getFullYear()) text += ' ' + d.getFullYear();
    return text + ' · ' + DNY[d.getDay()];
  }

  /* ---------- stav ---------- */

  var stav = null;
  var opravdovy = null;      // skutečná data stranou, když běží ukázka (ukazka.js)

  function cti(klic) {
    try { return global.localStorage.getItem(klic); } catch (e) { return null; }
  }

  function zapis(klic, hodnota) {
    try { global.localStorage.setItem(klic, hodnota); return true; }
    catch (e) {
      if (global.F && global.F.chybaUlozeni) global.F.chybaUlozeni(e);
      return false;
    }
  }

  function smaz(klic) {
    try { global.localStorage.removeItem(klic); } catch (e) { /* nevadí */ }
  }

  /** Poskládá stav z rozbaleného JSONu; při nesmyslu vrátí výchozí. */
  function nactiZTextu(text) {
    var z = vychoziStav();
    if (!text) { stav = z; return stav; }
    try {
      var d = JSON.parse(text);
      stav = {
        verze: VERZE_DAT,
        transakce: Array.isArray(d.transakce) ? d.transakce : [],
        kategorie: Array.isArray(d.kategorie) && d.kategorie.length ? d.kategorie : z.kategorie,
        ucty: Array.isArray(d.ucty) && d.ucty.length ? d.ucty : z.ucty,
        rozpocty: d.rozpocty && typeof d.rozpocty === 'object' ? d.rozpocty : {},
        cile: Array.isArray(d.cile) ? d.cile : [],
        dluhy: Array.isArray(d.dluhy) ? d.dluhy : [],
        pravidelne: Array.isArray(d.pravidelne) ? d.pravidelne : [],
        pravidla: d.pravidla && typeof d.pravidla === 'object' ? d.pravidla : {},
        nastaveni: Object.assign({}, z.nastaveni, d.nastaveni || {})
      };
    } catch (e) {
      stav = z;
    }
    // starší data měla místo ikon emoji
    stav.kategorie.forEach(function (k) { k.ikona = ikonaNaKlic(k.ikona); });
    stav.ucty.forEach(function (u) { u.ikona = ikonaNaKlic(u.ikona); });
    doplnElektroniku();
    return stav;
  }

  /** Elektronika přibyla ve 4.0 – starším datům se přidá jednou; když ji člověk smaže, zůstane smazaná. */
  function doplnElektroniku() {
    if (stav.nastaveni.maElektroniku) return;
    stav.nastaveni.maElektroniku = true;
    if (najdi(stav.kategorie, 'k-elektronika')) return;
    var nova = VYCHOZI_KATEGORIE.filter(function (k) { return k.id === 'k-elektronika'; })[0];
    stav.kategorie.push(kopie(nova));
  }

  /** Načte nešifrovaná data (režim bez zámku). */
  function nacti() { return nactiZTextu(cti(KLIC)); }

  function nastavSifru(s) { sifra = s || null; }
  function jeSifrovano() { return !!sifra; }
  function syrovyTrezor() { return cti(TREZOR); }
  function syrovaData() { return cti(KLIC); }
  function zapisTrezor(obal) { return zapis(TREZOR, obal); }
  function smazPlain() { smaz(KLIC); }
  function smazTrezor() { smaz(TREZOR); }

  /** Zapomene rozbalená data z paměti (při zamčení). */
  function zavri() { stav = null; sifra = null; opravdovy = null; }

  /** Vymění data v paměti za ukázková; skutečná nejdřív uloží a odloží stranou. */
  function zapniUkazku(data) {
    if (opravdovy || !stav) return;
    ulozHned();
    var puvodni = stav;
    nactiZTextu(JSON.stringify(data));
    opravdovy = puvodni;
  }

  function vypniUkazku() {
    if (!opravdovy) return;
    if (cekaUlozeni) { clearTimeout(cekaUlozeni); cekaUlozeni = null; }
    stav = opravdovy;
    opravdovy = null;
  }

  function jeUkazka() { return !!opravdovy; }

  var cekaUlozeni = null;
  var fronta = Promise.resolve();   // zápisy jdou za sebou, ne přes sebe

  function uloz() {
    if (cekaUlozeni) clearTimeout(cekaUlozeni);
    cekaUlozeni = setTimeout(ulozHned, 120);
  }

  function ulozHned() {
    if (cekaUlozeni) { clearTimeout(cekaUlozeni); cekaUlozeni = null; }
    if (!stav) return Promise.resolve(false);
    if (opravdovy) return Promise.resolve(true);      // ukázka se nikdy neukládá
    var text = JSON.stringify(stav);
    if (!sifra) {
      return Promise.resolve(zapis(KLIC, text));
    }
    fronta = fronta.then(function () {
      return sifra.zasifruj(text);
    }).then(function (obal) {
      return zapis(TREZOR, obal);
    }).catch(function (e) {
      if (global.F && global.F.chybaUlozeni) global.F.chybaUlozeni(e);
      return false;
    });
    return fronta;
  }

  /** Počká, až doběhnou všechny rozepsané zápisy (před zamčením). */
  function dopisAVycti() {
    return ulozHned().then(function () { return fronta; });
  }

  function noveId(predpona) {
    return (predpona || 't') + '-' + Date.now().toString(36) + '-' +
      Math.floor(Math.random() * 1e6).toString(36);
  }

  /* ---------- transakce ---------- */

  function pridejTransakci(t) {
    t.id = t.id || noveId('t');
    t.vytvoreno = Date.now();
    stav.transakce.push(t);
    uloz();
    return t;
  }

  function upravTransakci(id, zmeny) {
    var t = najdi(stav.transakce, id);
    if (!t) return null;
    Object.keys(zmeny).forEach(function (k) { t[k] = zmeny[k]; });
    uloz();
    return t;
  }

  function smazTransakci(id) {
    var i = indexPodleId(stav.transakce, id);
    if (i < 0) return false;
    var mela = stav.transakce[i].fotka;
    stav.transakce.splice(i, 1);
    uloz();
    if (mela) smazFotku(id);
    return true;
  }

  function najdi(pole, id) {
    for (var i = 0; i < pole.length; i++) if (pole[i].id === id) return pole[i];
    return null;
  }

  function indexPodleId(pole, id) {
    for (var i = 0; i < pole.length; i++) if (pole[i].id === id) return i;
    return -1;
  }

  function kategorie(id) {
    return najdi(stav.kategorie, id) ||
      { id: id, nazev: 'Bez kategorie', ikona: 'jine', typ: 'vydaj', barva: 4 };
  }

  function ucet(id) {
    return najdi(stav.ucty, id) ||
      { id: id, nazev: 'Neznámý účet', ikona: 'jine', pocatek: 0, barva: 4 };
  }

  /**
   * Rozpad transakce na dvojice kategorie + částka. Nákup rozepsaný na
   * položky se počítá po položkách, aby se každá věc započetla tam,
   * kam patří; ostatní záznamy vrátí jedinou dvojici.
   */
  function rozpad(t) {
    if (t.polozky && t.polozky.length) {
      return t.polozky.map(function (p) {
        return { kat: p.kat || t.kat, castka: p.castka };
      });
    }
    return [{ kat: t.kat, castka: t.castka }];
  }

  function soucetPolozek(polozky) {
    return (polozky || []).reduce(function (a, p) { return a + (Number(p.castka) || 0); }, 0);
  }

  function kategorieTypu(typ) {
    return stav.kategorie.filter(function (k) { return k.typ === typ; });
  }

  /* ---------- výpočty ---------- */

  function serazene() {
    return stav.transakce.slice().sort(function (a, b) {
      if (a.datum === b.datum) return (b.vytvoreno || 0) - (a.vytvoreno || 0);
      return a.datum < b.datum ? 1 : -1;
    });
  }

  function vMesici(rok, mesic) {
    var p = klicMesice(rok, mesic);
    return stav.transakce.filter(function (t) { return t.datum.slice(0, 7) === p; });
  }

  function souhrn(seznam) {
    var s = { prijmy: 0, vydaje: 0, pocetP: 0, pocetV: 0 };
    for (var i = 0; i < seznam.length; i++) {
      var t = seznam[i];
      if (t.typ === 'prijem') { s.prijmy += t.castka; s.pocetP++; }
      else if (t.typ === 'vydaj') { s.vydaje += t.castka; s.pocetV++; }
    }
    s.rozdil = s.prijmy - s.vydaje;
    return s;
  }

  function zustatekUctu(id) {
    var u = ucet(id);
    if (u.investice) return hodnotaInvestice(u);
    var z = Number(u.pocatek) || 0;
    for (var i = 0; i < stav.transakce.length; i++) {
      var t = stav.transakce[i];
      if (t.typ === 'prijem' && t.ucet === id) z += t.castka;
      else if (t.typ === 'vydaj' && t.ucet === id) z -= t.castka;
      else if (t.typ === 'prevod') {
        if (t.ucet === id) z -= t.castka;
        if (t.ucetDo === id) z += t.castka;
      }
    }
    return z;
  }

  function celkovyZustatek() {
    return bezneUcty().reduce(function (a, u) { return a + zustatekUctu(u.id); }, 0);
  }

  /** Výdaje seskupené po kategoriích, sestupně. */
  function podleKategorii(seznam, typ) {
    var mapa = {};
    for (var i = 0; i < seznam.length; i++) {
      var t = seznam[i];
      if (t.typ !== typ) continue;
      rozpad(t).forEach(function (d) {
        if (!mapa[d.kat]) mapa[d.kat] = { kat: d.kat, castka: 0, pocet: 0 };
        mapa[d.kat].castka += d.castka;
        mapa[d.kat].pocet++;
      });
    }
    return Object.keys(mapa).map(function (k) {
      var z = mapa[k], k2 = kategorie(k);
      z.nazev = k2.nazev; z.ikona = k2.ikona; z.barva = k2.barva;
      return z;
    }).sort(function (a, b) { return b.castka - a.castka; });
  }

  /** Posledních n měsíců včetně zadaného, od nejstaršího. */
  function poslednichMesicu(rok, mesic, n) {
    var vysledek = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(rok, mesic - i, 1);
      var s = souhrn(vMesici(d.getFullYear(), d.getMonth()));
      vysledek.push({
        rok: d.getFullYear(), mesic: d.getMonth(),
        popis: MESICE_KRATCE[d.getMonth()],
        prijmy: s.prijmy, vydaje: s.vydaje, rozdil: s.rozdil
      });
    }
    return vysledek;
  }

  /** Posledních n měsíců rozdělených na pět největších kategorií a zbytek (pořadí je pro všechny měsíce stejné). */
  function kategorieMesicu(rok, mesic, n) {
    var soucty = {}, mesice = poslednichMesicu(rok, mesic, n).map(function (m) {
      var podle = {};
      podleKategorii(vMesici(m.rok, m.mesic), 'vydaj').forEach(function (k) {
        podle[k.kat] = k.castka; soucty[k.kat] = (soucty[k.kat] || 0) + k.castka;
      });
      return { rok: m.rok, mesic: m.mesic, popis: m.popis, nazev: MESICE[m.mesic] + ' ' + m.rok, celkem: m.vydaje, podle: podle };
    });
    var poradi = Object.keys(soucty).sort(function (a, b) { return soucty[b] - soucty[a]; });
    var hlavni = poradi.length > 6 ? poradi.slice(0, 5) : poradi, zbytek = poradi.slice(hlavni.length);
    mesice.forEach(function (m) {
      m.casti = hlavni.map(function (k) { return m.podle[k] || 0; });
      if (zbytek.length) m.casti.push(zbytek.reduce(function (a, k) { return a + (m.podle[k] || 0); }, 0));
    });
    var seznam = hlavni.map(function (id) { var k = kategorie(id); return { kat: id, nazev: k.nazev, barva: k.barva }; });
    if (zbytek.length) seznam.push({ kat: '__ostatni', nazev: 'Ostatní (' + zbytek.length + ')', ostatni: true });
    return { mesice: mesice, kategorie: seznam };
  }

  function stavRozpoctu(rok, mesic) {
    var seznam = vMesici(rok, mesic);
    var utraceno = {};
    seznam.forEach(function (t) {
      if (t.typ !== 'vydaj') return;
      rozpad(t).forEach(function (d) {
        utraceno[d.kat] = (utraceno[d.kat] || 0) + d.castka;
      });
    });
    return Object.keys(stav.rozpocty)
      .filter(function (k) { return Number(stav.rozpocty[k]) > 0; })
      .map(function (k) {
        var limit = Number(stav.rozpocty[k]);
        var u = utraceno[k] || 0;
        var kat = kategorie(k);
        return {
          kat: k, nazev: kat.nazev, ikona: kat.ikona, barva: kat.barva,
          limit: limit, utraceno: u, zbyva: limit - u,
          podil: limit > 0 ? u / limit : 0
        };
      })
      .sort(function (a, b) { return b.podil - a.podil; });
  }

  /* ---------- dnes a tento týden ---------- */

  /** Pondělí týdne, do kterého spadá zadané datum (u nás začíná týden pondělím). */
  function pondeli(d) {
    var k = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var posun = (k.getDay() + 6) % 7;
    k.setDate(k.getDate() - posun);
    return k;
  }

  /** Souhrn za rozsah dat včetně obou krajů (ISO řetězce). */
  function souhrnRozsah(od, doKdy) {
    return souhrn(stav.transakce.filter(function (t) {
      return t.datum >= od && t.datum <= doKdy;
    }));
  }

  function souhrnDnes() {
    var d = dnesISO();
    return souhrnRozsah(d, d);
  }

  function souhrnTydne() {
    var dnes = new Date();
    return souhrnRozsah(naISO(pondeli(dnes)), naISO(dnes));
  }

  /* ---------- trend kategorií ---------- */

  /**
   * Srovná útratu kategorie za tento měsíc s průměrem předchozích šesti.
   * U rozdělaného měsíce porovnává stejně dlouhý úsek (do stejného dne),
   * jinak by rozdělaný měsíc vždycky vycházel jako úspora.
   * Vrací mapu id kategorie -> { prumer, podil, dni }.
   */
  function trendyKategorii(rok, mesic) {
    var dnes = new Date();
    var jeAktualni = (dnes.getFullYear() === rok && dnes.getMonth() === mesic);
    var poslDen = new Date(rok, mesic + 1, 0).getDate();
    var doDne = jeAktualni ? dnes.getDate() : poslDen;

    var ted = {}, drive = {}, meliDataMesice = {};
    for (var i = 0; i < stav.transakce.length; i++) {
      var t = stav.transakce[i];
      var r = +t.datum.slice(0, 4), m = +t.datum.slice(5, 7) - 1, d = +t.datum.slice(8, 10);
      var odstup = (rok - r) * 12 + (mesic - m);
      if (odstup >= 1 && odstup <= 6) meliDataMesice[odstup] = true;
      if (t.typ !== 'vydaj' || d > doDne) continue;
      rozpad(t).forEach(function (kus) {
        if (odstup === 0) ted[kus.kat] = (ted[kus.kat] || 0) + kus.castka;
        else if (odstup >= 1 && odstup <= 6) drive[kus.kat] = (drive[kus.kat] || 0) + kus.castka;
      });
    }

    var pocetMesicu = Object.keys(meliDataMesice).length;
    var vysledek = {};
    if (!pocetMesicu) return vysledek;

    Object.keys(ted).forEach(function (kat) {
      var prumer = (drive[kat] || 0) / pocetMesicu;
      if (prumer <= 0) return;                       // dřív se v kategorii neutrácelo
      vysledek[kat] = {
        prumer: prumer,
        podil: ted[kat] / prumer - 1,
        dni: doDne,
        mesicu: pocetMesicu,
        cely: !jeAktualni
      };
    });
    return vysledek;
  }

  /* ---------- šablony rychlého zápisu ---------- */

  function median(pole) {
    var s = pole.slice().sort(function (a, b) { return a - b; });
    var p = Math.floor(s.length / 2);
    return s.length % 2 ? s[p] : (s[p - 1] + s[p]) / 2;
  }

  /**
   * Nejčastější kombinace typ + kategorie + účet za poslední tři měsíce.
   * Částka = nejčastější přesná hodnota, jinak medián.
   */
  function sablony(kolik) {
    var hranice = new Date();
    hranice.setDate(hranice.getDate() - 90);
    var od = naISO(hranice);

    var mapa = {};
    stav.transakce.forEach(function (t) {
      // z e-mailu a pravidelné platby se zapisují samy, šablony jsou pro ruční zápis
      if (t.typ === 'prevod' || t.datum < od || t.imp || t.zdroj) return;
      var k = t.typ + '|' + t.kat + '|' + t.ucet;
      if (!mapa[k]) mapa[k] = { typ: t.typ, kat: t.kat, ucet: t.ucet, pocet: 0, castky: [], pozn: {} };
      mapa[k].pocet++;
      mapa[k].castky.push(t.castka);
      var p = (t.pozn || '').trim();
      if (p) mapa[k].pozn[p] = (mapa[k].pozn[p] || 0) + 1;
    });

    return Object.keys(mapa).map(function (k) {
      var z = mapa[k];
      var cetnost = {}, nej = null, nejPocet = 0;
      z.castky.forEach(function (c) {
        cetnost[c] = (cetnost[c] || 0) + 1;
        if (cetnost[c] > nejPocet) { nejPocet = cetnost[c]; nej = c; }
      });
      z.castka = nejPocet >= 2 ? Number(nej) : Math.round(median(z.castky));
      var kat = kategorie(z.kat);
      var nejPozn = null;
      Object.keys(z.pozn).forEach(function (p) {
        if (z.pozn[p] * 2 > z.pocet && (!nejPozn || z.pozn[p] > z.pozn[nejPozn])) nejPozn = p;
      });
      z.poznamka = nejPozn || '';
      z.nazev = kat.nazev;
      z.ikona = kat.ikona;
      z.barva = kat.barva;
      return z;
    }).filter(function (z) {
      return z.pocet >= 2 && z.castka > 0;
    }).sort(function (a, b) {
      return b.pocet - a.pocet;
    }).slice(0, kolik || 3);
  }

  /**
   * Kategorie daného typu seřazené podle toho, jak často se poslední
   * tři měsíce používaly; nepoužité zůstávají ve výchozím pořadí.
   */
  function kategoriePodlePouziti(typ) {
    var hranice = new Date();
    hranice.setDate(hranice.getDate() - 90);
    var od = naISO(hranice);
    var pocty = {};
    stav.transakce.forEach(function (t) {
      if (t.typ !== typ || t.datum < od) return;
      rozpad(t).forEach(function (d) { pocty[d.kat] = (pocty[d.kat] || 0) + 1; });
    });
    var seznam = kategorieTypu(typ);
    return seznam.map(function (k, i) { return { k: k, i: i, n: pocty[k.id] || 0 }; })
      .sort(function (a, b) { return (b.n - a.n) || (a.i - b.i); })
      .map(function (x) { return x.k; });
  }

  /* ---------- obchody, pravidelné platby, srovnání ---------- */

  /** Klíč obchodu: z e-mailu uložený, u ručního zápisu z poznámky. */
  function klicObchodu(t) {
    if (t.klic) return t.klic;
    if (!t.pozn || !global.FObchody) return '';
    return global.FObchody.klic({ nazev: t.pozn });
  }

  /** „LIDL DEKUJE ZA NAKUP, Praha“ → „Lidl Dekuje Za Nakup“ – čitelnější jméno obchodu. */
  function hezkyNazev(text) {
    var s = String(text || '').split(' · ')[0].split(',')[0]
      .replace(/\s+\d[\d\s]*$/, '').replace(/\*\d+/g, '').trim();
    if (s.length > 3 && s === s.toUpperCase()) {
      s = s.toLowerCase().replace(/(^|[\s.\-])([a-zá-ž])/g, function (m, a, b) { return a + b.toUpperCase(); });
    }
    s = s.slice(0, 32);
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Bez názvu';
  }

  function seskupPodleObchodu(seznam) {
    var mapa = {};
    seznam.forEach(function (t) {
      if (t.typ !== 'vydaj') return;
      var k = klicObchodu(t);
      if (!k) return;
      if (!mapa[k]) mapa[k] = { klic: k, castka: 0, pocet: 0, nazvy: {}, kat: {}, transakce: [] };
      var z = mapa[k];
      z.castka += t.castka; z.pocet++;
      z.transakce.push(t);
      var n = hezkyNazev(t.pozn);
      z.nazvy[n] = (z.nazvy[n] || 0) + 1;
      z.kat[t.kat] = (z.kat[t.kat] || 0) + 1;
    });
    return Object.keys(mapa).map(function (k) {
      var z = mapa[k];
      z.nazev = nejcastejsi(z.nazvy);
      var kat = kategorie(nejcastejsi(z.kat));
      z.ikona = kat.ikona; z.barva = kat.barva; z.katId = kat.id;
      return z;
    });
  }

  function nejcastejsi(cetnosti) {
    var nej = null;
    Object.keys(cetnosti).forEach(function (k) { if (nej === null || cetnosti[k] > cetnosti[nej]) nej = k; });
    return nej;
  }

  /** Kde se nejvíc utrácí – obchody za zadané transakce, sestupně. */
  function podleObchodu(seznam) {
    return seskupPodleObchodu(seznam).sort(function (a, b) { return b.castka - a.castka; });
  }

  /**
   * Pravidelné platby rozpoznané z historie: stejný obchod aspoň ve dvou
   * měsících po sobě, nanejvýš jednou (dvakrát) za měsíc a s podobnou
   * částkou. Nákupy v Lidlu tak mezi ně nespadnou, Netflix a nájem ano.
   */
  function pravidelnePlatby() {
    var dnes = new Date();
    var od = new Date(dnes); od.setDate(od.getDate() - 200);
    var odISO = naISO(od);
    var nedavno = new Date(dnes); nedavno.setDate(nedavno.getDate() - 45);
    var nedavnoISO = naISO(nedavno);
    var skupiny = seskupPodleObchodu(stav.transakce.filter(function (t) { return t.datum >= odISO; }));
    var vysledek = [];
    skupiny.forEach(function (z) {
      var mesice = {};
      z.transakce.forEach(function (t) { mesice[t.datum.slice(0, 7)] = (mesice[t.datum.slice(0, 7)] || 0) + 1; });
      var klice = Object.keys(mesice).sort();
      if (klice.length < 2) return;
      if (z.pocet / klice.length > 1.3) return;            // chodí se tam častěji než jednou měsíčně
      var poSobe = klice.some(function (k, i) { return i > 0 && dalsiMesic(klice[i - 1]) === k; });
      if (!poSobe) return;
      var castky = z.transakce.map(function (t) { return t.castka; });
      var med = median(castky);
      var podobne = castky.filter(function (c) { return Math.abs(c - med) <= med * 0.2; }).length;
      if (podobne < castky.length * 0.75) return;
      var posledni = z.transakce.reduce(function (a, t) { return t.datum > a.datum ? t : a; });
      if (posledni.datum < nedavnoISO) return;             // už se neplatí
      var p = zISO(posledni.datum);
      var dalsi = new Date(p.getFullYear(), p.getMonth() + 1, Math.min(p.getDate(), 28));
      vysledek.push({
        nazev: z.nazev, klic: z.klic, castka: Math.round(med * 100) / 100,
        ikona: z.ikona, barva: z.barva, katId: z.katId,
        mesicu: klice.length, dalsi: naISO(dalsi)
      });
    });
    return vysledek.sort(function (a, b) { return b.castka - a.castka; });
  }

  /**
   * Útrata tohoto měsíce proti stejnému úseku minulého (do stejného dne).
   * U uplynulého měsíce se srovnává celý s celým.
   */
  function srovnaniSMinulym(rok, mesic) {
    var dnes = new Date();
    var jeAktualni = dnes.getFullYear() === rok && dnes.getMonth() === mesic;
    var doDne = jeAktualni ? dnes.getDate() : 31;
    var min = new Date(rok, mesic - 1, 1);
    function utrata(r, m) {
      return vMesici(r, m).reduce(function (a, t) {
        return a + (t.typ === 'vydaj' && +t.datum.slice(8, 10) <= doDne ? t.castka : 0);
      }, 0);
    }
    var ted = utrata(rok, mesic), minule = utrata(min.getFullYear(), min.getMonth());
    return {
      ted: ted, minule: minule, mesic: min.getMonth(),
      podil: minule > 0 ? ted / minule - 1 : null, doDne: jeAktualni ? doDne : null
    };
  }

  /* ---------- podklady pro grafy ---------- */

  var DNY_KRATCE = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];

  /** Výdaje po jednotlivých dnech měsíce. */
  function dennitrata(rok, mesic) {
    var poslDen = new Date(rok, mesic + 1, 0).getDate();
    var pole = [];
    for (var d = 1; d <= poslDen; d++) pole.push({ den: d, vydaje: 0, pocet: 0 });
    vMesici(rok, mesic).forEach(function (t) {
      if (t.typ !== 'vydaj') return;
      var d = +t.datum.slice(8, 10);
      if (pole[d - 1]) { pole[d - 1].vydaje += t.castka; pole[d - 1].pocet++; }
    });
    return pole;
  }

  /** Narůstající útrata dne po dni – tento měsíc proti předchozímu. */
  function kumulativne(rok, mesic) {
    function rada(r, m) {
      var poslDen = new Date(r, m + 1, 0).getDate();
      var denni = new Array(poslDen + 1).join('0').split('').map(Number);
      vMesici(r, m).forEach(function (t) {
        if (t.typ !== 'vydaj') return;
        denni[+t.datum.slice(8, 10) - 1] += t.castka;
      });
      var soucet = 0;
      return denni.map(function (v) { soucet += v; return soucet; });
    }
    var predchozi = new Date(rok, mesic - 1, 1);
    return {
      ted: rada(rok, mesic),
      minule: rada(predchozi.getFullYear(), predchozi.getMonth()),
      popisMinule: MESICE[predchozi.getMonth()]
    };
  }

  /** Zůstatek ke konci každého z posledních n měsíců. */
  function zustatkyMesicu(rok, mesic, n) {
    var pocatek = bezneUcty().reduce(function (a, u) { return a + (Number(u.pocatek) || 0); }, 0);
    var inv = {};
    investice().forEach(function (u) { inv[u.id] = true; });
    var vysledek = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(rok, mesic - i + 1, 0);       // poslední den měsíce
      var hranice = naISO(d);
      var zmena = 0;
      stav.transakce.forEach(function (t) {
        if (t.datum > hranice) return;
        if (t.typ === 'prevod') {            // jen vklad do investice nebo výběr z ní
          zmena += (inv[t.ucet] ? t.castka : 0) - (inv[t.ucetDo] ? t.castka : 0);
          return;
        }
        if (inv[t.ucet]) return;
        if (t.typ === 'prijem') zmena += t.castka;
        else if (t.typ === 'vydaj') zmena -= t.castka;
      });
      vysledek.push({
        rok: d.getFullYear(), mesic: d.getMonth(),
        popis: MESICE_KRATCE[d.getMonth()],
        zustatek: pocatek + zmena
      });
    }
    return vysledek;
  }

  /** Výdaje podle dne v týdnu (pondělí první) za zadaný měsíc. */
  function podleDneVTydnu(rok, mesic) {
    var pole = DNY_KRATCE.map(function (p) { return { popis: p, vydaje: 0, pocet: 0 }; });
    vMesici(rok, mesic).forEach(function (t) {
      if (t.typ !== 'vydaj') return;
      var i = (zISO(t.datum).getDay() + 6) % 7;
      pole[i].vydaje += t.castka;
      pole[i].pocet++;
    });
    return pole;
  }

  /** Výdaje podle účtu – odkud peníze odcházejí. */
  function podleUctu(seznam) {
    var mapa = {};
    seznam.forEach(function (t) {
      if (t.typ !== 'vydaj') return;
      mapa[t.ucet] = (mapa[t.ucet] || 0) + t.castka;
    });
    return Object.keys(mapa).map(function (id) {
      var u = ucet(id);
      return { kat: id, nazev: u.nazev, ikona: u.ikona, barva: u.barva, castka: mapa[id], pocet: 0 };
    }).sort(function (a, b) { return b.castka - a.castka; });
  }

  /* ---------- účtenky (fotky v IndexedDB) ---------- */

  var DB_NAZEV = 'moje-finance-fotky';
  var DB_SKLAD = 'fotky';
  var dbSlib = null;

  function db() {
    if (dbSlib) return dbSlib;
    dbSlib = new Promise(function (splnit, zamitnout) {
      if (!global.indexedDB) { zamitnout(new Error('bez IndexedDB')); return; }
      var zadost = global.indexedDB.open(DB_NAZEV, 1);
      zadost.onupgradeneeded = function () {
        var d = zadost.result;
        if (!d.objectStoreNames.contains(DB_SKLAD)) d.createObjectStore(DB_SKLAD, { keyPath: 'id' });
      };
      zadost.onsuccess = function () { splnit(zadost.result); };
      zadost.onerror = function () { zamitnout(zadost.error); };
    });
    return dbSlib;
  }

  function operace(rezim, prace) {
    return db().then(function (d) {
      return new Promise(function (splnit, zamitnout) {
        var tr = d.transaction(DB_SKLAD, rezim);
        var zadost = prace(tr.objectStore(DB_SKLAD));
        zadost.onsuccess = function () { splnit(zadost.result); };
        zadost.onerror = function () { zamitnout(zadost.error); };
      });
    });
  }

  /** Uloží fotku k transakci; se zapnutým zámkem zašifrovanou. */
  function ulozFotku(id, bajty) {
    if (opravdovy) return Promise.resolve();
    var pripravit = sifra && sifra.zasifrujBin
      ? sifra.zasifrujBin(bajty).then(function (s) { return { data: s, sifrovano: true }; })
      : Promise.resolve({ data: bajty, sifrovano: false });
    return pripravit.then(function (z) {
      return operace('readwrite', function (sklad) {
        return sklad.put({ id: id, data: z.data, sifrovano: z.sifrovano });
      });
    });
  }

  function nactiFotku(id) {
    return operace('readonly', function (sklad) { return sklad.get(id); })
      .then(function (z) {
        if (!z) return null;
        if (!z.sifrovano) return z.data;
        if (!sifra || !sifra.desifrujBin) return null;
        return sifra.desifrujBin(z.data);
      });
  }

  function smazFotku(id) {
    if (opravdovy) return Promise.resolve();
    return operace('readwrite', function (sklad) { return sklad.delete(id); })
      .catch(function () { /* fotka nebyla, nevadí */ });
  }

  function vsechnyFotky() {
    return operace('readonly', function (sklad) { return sklad.getAll(); })
      .then(function (zaznamy) {
        return Promise.all((zaznamy || []).map(function (z) {
          var data = (z.sifrovano && sifra && sifra.desifrujBin)
            ? sifra.desifrujBin(z.data) : Promise.resolve(z.data);
          return Promise.resolve(data).then(function (d) { return { id: z.id, data: d }; });
        }));
      })
      .catch(function () { return []; });
  }

  /** Přepíše všechny fotky současnou šifrou (po zapnutí či vypnutí zámku). */
  function prepisFotky(fotky) {
    return fotky.reduce(function (retez, f) {
      return retez.then(function () { return ulozFotku(f.id, f.data); });
    }, Promise.resolve());
  }

  function maFotku(t) { return !!(t && t.fotka); }

  /* ---------- pravidelné platby ---------- */

  /** Doplní chybějící pravidelné platby za uplynulé měsíce. Vrátí počet přidaných. */
  function dopisPravidelne() {
    var dnes = new Date();
    var pridano = 0;
    stav.pravidelne.forEach(function (p) {
      if (!p.od) p.od = klicMesice(dnes.getFullYear(), dnes.getMonth());
      var start = p.posledni ? dalsiMesic(p.posledni) : p.od;
      var kurzor = start;
      var pojistka = 0;
      while (kurzor <= klicMesice(dnes.getFullYear(), dnes.getMonth()) && pojistka++ < 240) {
        var rok = +kurzor.slice(0, 4), mes = +kurzor.slice(5, 7) - 1;
        var poslDen = new Date(rok, mes + 1, 0).getDate();
        var den = Math.min(p.den || 1, poslDen);
        var datum = kurzor + '-' + dvojcisli(den);
        if (zISO(datum) <= dnes) {
          pridejTransakci({
            datum: datum, castka: p.castka, typ: p.typ, kat: p.kat,
            ucet: p.ucet, ucetDo: null,
            pozn: p.pozn || p.nazev || '', zdroj: p.id
          });
          p.posledni = kurzor;
          pridano++;
        }
        kurzor = dalsiMesic(kurzor);
      }
    });
    if (pridano) uloz();
    return pridano;
  }

  function dalsiMesic(klic) {
    var rok = +klic.slice(0, 4), mes = +klic.slice(5, 7) - 1;
    var d = new Date(rok, mes + 1, 1);
    return klicMesice(d.getFullYear(), d.getMonth());
  }

  /* ---------- export ---------- */

  function doJson() {
    return JSON.stringify({
      aplikace: 'Moje finance', verze: VERZE_DAT,
      zaloha: new Date().toISOString(),
      transakce: stav.transakce, kategorie: stav.kategorie, ucty: stav.ucty,
      rozpocty: stav.rozpocty, cile: stav.cile, dluhy: stav.dluhy, pravidelne: stav.pravidelne, pravidla: stav.pravidla,
      nastaveni: stav.nastaveni
    }, null, 1);
  }

  function bunkaCsv(h) {
    var s = String(h == null ? '' : h);
    if (s.indexOf('"') >= 0 || s.indexOf(';') >= 0 || s.indexOf('\n') >= 0) {
      return '"' + s.split('"').join('""') + '"';
    }
    return s;
  }

  function doCsv() {
    var radky = [['Datum', 'Typ', 'Kategorie', 'Ucet', 'Kam', 'Castka', 'Poznamka',
      'Polozky', 'Uctenka']];
    serazene().slice().reverse().forEach(function (t) {
      radky.push([
        t.datum,
        t.typ === 'vydaj' ? 'Výdaj' : (t.typ === 'prijem' ? 'Příjem' : 'Převod'),
        t.typ === 'prevod' ? '' : kategorie(t.kat).nazev,
        ucet(t.ucet).nazev,
        t.ucetDo ? ucet(t.ucetDo).nazev : '',
        String(t.castka).replace('.', ','),
        t.pozn || '',
        (t.polozky || []).map(function (p) {
          return (p.nazev || kategorie(p.kat).nazev) + ' ' + String(p.castka).replace('.', ',');
        }).join(' + '),
        t.fotka ? 'ano' : ''
      ]);
    });
    // BOM, aby Excel poznal diakritiku
    return '﻿' + radky.map(function (r) {
      return r.map(bunkaCsv).join(';');
    }).join('\r\n');
  }

  /* ---------- záloha včetně účtenek ---------- */

  function bajtyNaB64(buf) {
    var b = new Uint8Array(buf), s = '', krok = 8192;
    for (var i = 0; i < b.length; i += krok) {
      s += String.fromCharCode.apply(null, b.subarray(i, i + krok));
    }
    return global.btoa(s);
  }

  function b64NaBajty(text) {
    var bin = global.atob(text), b = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b.buffer;
  }

  /** Kompletní záloha – i s fotkami účtenek, aby se nedaly ztratit. */
  function doJsonSFotkami() {
    return vsechnyFotky().then(function (fotky) {
      var obal = JSON.parse(doJson());
      obal.fotky = {};
      fotky.forEach(function (f) { obal.fotky[f.id] = bajtyNaB64(f.data); });
      return JSON.stringify(obal, null, 1);
    });
  }

  function nactiZalohu(text) {
    if (opravdovy) throw new Error('Nejdřív ukončete ukázku.');
    var d = JSON.parse(text);
    if (!d || !Array.isArray(d.transakce)) throw new Error('Soubor nevypadá jako záloha této aplikace.');
    var z = vychoziStav();
    stav.transakce = d.transakce;
    stav.kategorie = Array.isArray(d.kategorie) && d.kategorie.length ? d.kategorie : z.kategorie;
    stav.ucty = Array.isArray(d.ucty) && d.ucty.length ? d.ucty : z.ucty;
    stav.rozpocty = d.rozpocty && typeof d.rozpocty === 'object' ? d.rozpocty : {};
    stav.cile = Array.isArray(d.cile) ? d.cile : [];
    stav.dluhy = Array.isArray(d.dluhy) ? d.dluhy : [];
    stav.pravidelne = Array.isArray(d.pravidelne) ? d.pravidelne : [];
    stav.pravidla = d.pravidla && typeof d.pravidla === 'object' ? d.pravidla : {};
    stav.nastaveni = Object.assign({}, z.nastaveni, d.nastaveni || {});
    stav.kategorie.forEach(function (k) { k.ikona = ikonaNaKlic(k.ikona); });
    stav.ucty.forEach(function (u) { u.ikona = ikonaNaKlic(u.ikona); });
    doplnElektroniku();
    ulozHned();
    if (d.fotky) {
      Object.keys(d.fotky).forEach(function (id) {
        try { ulozFotku(id, b64NaBajty(d.fotky[id])); } catch (e) { /* poškozená fotka */ }
      });
    }
    return stav.transakce.length;
  }

  /** Zapomenutý PIN: zahodí zašifrovaná data i účtenky, které už nikdo neotevře. */
  function smazZamcene() {
    return operace('readwrite', function (sklad) { return sklad.clear(); })
      .catch(function () { /* žádné účtenky */ })
      .then(function () { smazTrezor(); smaz(KLIC); });
  }

  function vymazVse() {
    if (opravdovy) return;
    stav = vychoziStav();
    ulozHned();
  }

  /* ---------- rozhraní ---------- */


  /* ---------- 4.0: přesuny mezi vlastními účty ---------- */

  /**
   * Stejná částka odešla z jednoho účtu a do tří dnů přišla na jiný = nejspíš jen přesun.
   * Bere jen nezařazené platby, aby se nespároval třeba oběd s penězi od kamaráda.
   */
  function moznePresuny() {
    var odesle = [], dosle = [], pouzite = {}, pary = [];
    stav.transakce.forEach(function (t) {
      if (t.neniPresun || t.polozky) return;
      if (t.typ === 'vydaj' && (t.kat === 'k-jine' || t.kat === 'k-sporeni')) odesle.push(t);
      if (t.typ === 'prijem' && t.kat === 'p-jine') dosle.push(t);
    });
    odesle.forEach(function (o) {
      dosle.forEach(function (d) {
        var dni = Math.abs(zISO(o.datum) - zISO(d.datum)) / 86400000;
        if (o.ucet !== d.ucet && Math.abs(o.castka - d.castka) < 0.005 && dni < 3.5) pary.push({ z: o, na: d, dni: dni });
      });
    });
    return pary.sort(function (a, b) { return a.dni - b.dni; }).filter(function (p) {
      if (pouzite[p.z.id] || pouzite[p.na.id]) return false;
      return (pouzite[p.z.id] = pouzite[p.na.id] = true);
    });
  }

  /** Z výdaje a příjmu udělá jeden převod; pamatuje si oba otisky, ať se nic nenačte znovu. */
  function spojPresun(z, na) {
    var t = Object.assign({}, z, { typ: 'prevod', kat: null, ucetDo: na.ucet, imp2: na.imp || null });
    stav.transakce[indexPodleId(stav.transakce, z.id)] = t;
    smazTransakci(na.id);
    return t;
  }

  /* ---------- 4.1: investice ----------
     Investice je účet s `investice: true`. Vklad je převod z běžného účtu, takže není výdaj.
     `pocatek` = kolik bylo vloženo ke dni `od`, `hodnoty` = [{ d, c, v }] co člověk opsal z appky brokera
     (d = den, v = čas zápisu, aby se pohyb ze stejného dne nezapočítal dvakrát). */

  function bezneUcty() { return stav.ucty.filter(function (u) { return !u.investice; }); }
  function investice() { return stav.ucty.filter(function (u) { return u.investice; }); }

  function jePo(t, den, cas) {
    return !den || t.datum > den || (t.datum === den && t.vytvoreno > (cas || 0));
  }

  /** Čistý tok do investice po okamžiku (den, cas) a nejpozději `doDne`; `jenVklady` vynechá dividendy a poplatky. */
  function tokInvestice(id, den, cas, doDne, jenVklady) {
    return stav.transakce.reduce(function (a, t) {
      if (!jePo(t, den, cas) || (doDne && t.datum > doDne)) return a;
      if (t.typ === 'prevod') return a + (t.ucetDo === id ? t.castka : 0) - (t.ucet === id ? t.castka : 0);
      if (jenVklady || t.ucet !== id) return a;
      return a + (t.typ === 'prijem' ? t.castka : -t.castka);
    }, 0);
  }

  function vlozeno(u, doDne) {
    return (Number(u.pocatek) || 0) + tokInvestice(u.id, u.od, u.odCas, doDne, true);
  }

  function posledniHodnota(u, doDne) {
    return (u.hodnoty || []).filter(function (h) { return !doDne || h.d <= doDne; })
      .sort(function (a, b) { return a.d < b.d ? 1 : -1; })[0] || null;
  }

  /** Poslední opsaná hodnota + co od té doby přibylo nebo ubylo. */
  function hodnotaInvestice(u, doDne) {
    var h = posledniHodnota(u, doDne);
    if (!h) return (Number(u.pocatek) || 0) + tokInvestice(u.id, u.od, u.odCas, doDne, false);
    return h.c + tokInvestice(u.id, h.d, h.v, doDne, false);
  }

  function zapisHodnotu(u, castka) {
    var d = dnesISO();
    u.hodnoty = (u.hodnoty || []).filter(function (h) { return h.d !== d; });
    u.hodnoty.push({ d: d, c: castka, v: Date.now() });
  }

  function souhrnInvestic() {
    // u `jenOdhad` se neví, kolik se vložilo; zisk se počítá jen ze zbytku
    var s = { vlozeno: 0, hodnota: 0, zisk: 0, seZiskem: 0, pridano: 0 };
    var letos = dnesISO().slice(0, 4) + '-01-01';
    s.polozky = investice().map(function (u) {
      var p = { id: u.id, nazev: u.nazev, barva: u.barva, vlozeno: vlozeno(u), hodnota: hodnotaInvestice(u), posledni: posledniHodnota(u), jenOdhad: !!u.jenOdhad };
      p.zisk = p.hodnota - p.vlozeno;
      p.pridano = stav.transakce.reduce(function (a, t) {
        return t.typ !== 'prevod' || t.datum < letos ? a : a + (t.ucetDo === u.id ? t.castka : 0) - (t.ucet === u.id ? t.castka : 0);
      }, 0);
      s.pridano += p.pridano;
      if (!p.jenOdhad) { s.vlozeno += p.vlozeno; s.zisk += p.zisk; s.seZiskem++; }
      s.hodnota += p.hodnota;
      return p;
    }).sort(function (a, b) { return b.hodnota - a.hodnota; });
    return s;
  }

  /** Konce měsíců: vloženo a hodnota. Začíná měsícem, od kterého se o investicích něco ví. */
  function vyvojInvestic(n) {
    var d = new Date(), pole = [];
    var zacatky = {};
    investice().forEach(function (u) {
      zacatky[u.id] = stav.transakce.reduce(function (a, t) {
        return (t.ucet === u.id || t.ucetDo === u.id) && jePo(t, u.od, u.odCas) && t.datum < a ? t.datum : a;
      }, u.od || '9999');
    });
    for (var i = n - 1; i >= 0; i--) {
      var k = new Date(d.getFullYear(), d.getMonth() - i + 1, 0), hranice = naISO(k);
      var b = { popis: MESICE_KRATCE[k.getMonth()], vlozeno: 0, hodnota: 0 }, zname = false;
      investice().forEach(function (u) {
        if (zacatky[u.id] > hranice) return;
        zname = true;
        b.vlozeno += vlozeno(u, hranice); b.hodnota += hodnotaInvestice(u, hranice);
      });
      if (zname) pole.push(b);
    }
    return pole;
  }

  /** Kolik vyroste z `start` a měsíčního vkladu za `let` let při ročním výnosu `vynos` %. */
  function narust(start, mesicne, vynos, roku) {
    var r = Math.pow(1 + vynos / 100, 1 / 12) - 1, pole = [{ vlozeno: start, hodnota: start }], h = start;
    for (var m = 1; m <= roku * 12; m++) {
      h = h * (1 + r) + mesicne;
      if (m % 12 === 0) pole.push({ vlozeno: start + mesicne * m, hodnota: h });
    }
    return pole;
  }

  /* ---------- 4.1: plány ---------- */

  /** Průměr posledních až 3 celých měsíců: příjmy, výdaje a vklady do investic mimo `bezUctu`. */
  function obvyklyMesic(bezUctu) {
    var d = new Date(), ted = poradiMesice(d.getFullYear(), d.getMonth());
    var n = Math.min(3, ted - prvniMesic()), v = { mesicu: n, prijmy: 0, vydaje: 0, investice: 0 };
    if (!(n >= 1)) { v.mesicu = 0; return v; }
    var inv = {};
    investice().forEach(function (u) { if (!bezUctu || !bezUctu[u.id]) inv[u.id] = true; });
    stav.transakce.forEach(function (t) {
      var o = ted - poradiZData(t.datum);
      if (o < 1 || o > n) return;
      if (t.typ === 'prijem') v.prijmy += t.castka / n;
      else if (t.typ === 'vydaj') v.vydaje += t.castka / n;
      else v.investice += ((inv[t.ucetDo] ? t.castka : 0) - (inv[t.ucet] ? t.castka : 0)) / n;
    });
    return v;
  }

  /** Stav jednoho plánu: kolik je, kolik chybí a kolik měsíčně odkládat. */
  function stavCile(c) {
    var u = c.ucet && najdi(stav.ucty, c.ucet);
    var mam = Math.max(0, u ? zustatekUctu(u.id) : Number(c.mam) || 0);
    var v = { mam: mam, zbyva: Math.max(0, c.cil - mam), podil: c.cil > 0 ? Math.min(1, mam / c.cil) : 0, ucet: u || null };
    v.hotovo = v.zbyva < 0.5;
    if (c.termin && !v.hotovo) {
      var d = new Date();
      var m = poradiMesice(+c.termin.slice(0, 4), +c.termin.slice(5, 7) - 1) - poradiMesice(d.getFullYear(), d.getMonth());
      v.poTerminu = m < 0;
      v.mesicu = Math.max(1, m);
      v.mesicne = v.zbyva / v.mesicu;
    }
    return v;
  }

  /* ---------- 4.0: srovnání měsíců a let, klouzavý průměr ---------- */

  function poradiMesice(rok, mesic) { return rok * 12 + mesic; }
  function poradiZData(iso) { return poradiMesice(+iso.slice(0, 4), +iso.slice(5, 7) - 1); }

  /** Pořadí prvního měsíce se záznamem; starší měsíce nejsou nula, ale „nevíme“. */
  function prvniMesic() {
    return stav.transakce.reduce(function (a, t) { return Math.min(a, poradiZData(t.datum)); }, Infinity);
  }

  /** Součty výdajů po měsících: { pořadí měsíce: částka }, volitelně jen jedna kategorie. */
  function vydajePoMesicich(kat) {
    var mapa = {};
    stav.transakce.forEach(function (t) {
      if (t.typ !== 'vydaj') return;
      var p = poradiZData(t.datum);
      rozpad(t).forEach(function (kus) {
        if (!kat || kus.kat === kat) mapa[p] = (mapa[p] || 0) + kus.castka;
      });
    });
    return mapa;
  }

  /**
   * Posledních `n` měsíců s klouzavým průměrem za `okno` měsíců.
   * Rozběhnutý měsíc do průměru nepatří – ještě není celý a stahoval by ho dolů.
   */
  function mesiceSPrumerem(rok, mesic, n, okno, kat) {
    var mapa = vydajePoMesicich(kat);
    var prvni = prvniMesic();
    var ted = new Date();
    var bezi = poradiMesice(ted.getFullYear(), ted.getMonth());
    var konec = poradiMesice(rok, mesic);
    var pole = [];
    for (var p = konec - n + 1; p <= konec; p++) {
      var soucet = 0, pocet = 0;
      for (var q = p - okno + 1; q <= p; q++) {
        if (q < prvni || q >= bezi) continue;
        soucet += mapa[q] || 0; pocet++;
      }
      pole.push({
        rok: Math.floor(p / 12), mesic: p % 12, popis: MESICE_KRATCE[p % 12],
        vydaje: mapa[p] || 0, prumer: pocet ? soucet / pocet : null,
        bezi: p === bezi, znamy: p >= prvni
      });
    }
    return pole;
  }

  /** Do kterého dne se měsíc počítá: běžící do dneška, hotový celý. */
  function denKonce(rok, mesic) {
    var d = new Date();
    return d.getFullYear() === rok && d.getMonth() === mesic ? d.getDate() : 31;
  }

  /**
   * Kategorie: tento měsíc × minulý × průměr tří předchozích.
   * U běžícího měsíce se i ty starší berou jen do stejného dne.
   */
  function srovnaniKategorii(rok, mesic) {
    var konec = poradiMesice(rok, mesic), doDne = denKonce(rok, mesic), prvni = prvniMesic();
    var mapa = {}, soucet = { ted: 0, minule: 0, prumer: 0 };
    var mesicu = Math.max(0, Math.min(3, konec - prvni));
    stav.transakce.forEach(function (t) {
      if (t.typ !== 'vydaj' || +t.datum.slice(8, 10) > doDne) return;
      var odstup = konec - poradiZData(t.datum);
      if (odstup < 0 || odstup > 3) return;
      rozpad(t).forEach(function (kus) {
        var z = mapa[kus.kat] || (mapa[kus.kat] = { kat: kus.kat, ted: 0, minule: 0, prumer: 0 });
        if (odstup === 0) { z.ted += kus.castka; soucet.ted += kus.castka; }
        if (odstup === 1) { z.minule += kus.castka; soucet.minule += kus.castka; }
        if (odstup >= 1) { z.prumer += kus.castka / mesicu; soucet.prumer += kus.castka / mesicu; }
      });
    });
    return { doDne: doDne, mesicu: mesicu, soucet: soucet, kategorie: popisKategorie(mapa, 'prumer') };
  }

  function popisKategorie(mapa, druhy) {
    return Object.keys(mapa).map(function (id) {
      var k = kategorie(id), z = mapa[id];
      z.nazev = k.nazev; z.ikona = k.ikona; z.barva = k.barva;
      return z;
    }).sort(function (a, b) { return b.ted - a.ted || b[druhy] - a[druhy]; });
  }

  /** Odhad celého běžícího měsíce: co je utraceno + kolik po tomhle dni obvykle ještě odejde. */
  function odhadMesice(rok, mesic) {
    var d = new Date();
    if (d.getFullYear() !== rok || d.getMonth() !== mesic) return null;
    var konec = poradiMesice(rok, mesic);
    var mesicu = Math.min(3, konec - prvniMesic());
    if (!(mesicu >= 1)) return null;
    var ted = 0, zbytek = 0;
    stav.transakce.forEach(function (t) {
      if (t.typ !== 'vydaj') return;
      var odstup = konec - poradiZData(t.datum);
      if (odstup === 0) ted += t.castka;
      else if (odstup >= 1 && odstup <= mesicu && +t.datum.slice(8, 10) > d.getDate()) zbytek += t.castka;
    });
    return ted + zbytek / mesicu;
  }

  /** Rok proti předchozímu. Běžící rok se srovnává jen se stejně dlouhým kusem loňska. */
  function srovnaniLet(rok) {
    var d = new Date(), bezi = d.getFullYear() === rok;
    var hranice = bezi ? dnesISO().slice(5) : '12-31';
    var mesice = MESICE_KRATCE.map(function (p, i) { return { mesic: i, popis: p, ted: 0, loni: 0 }; });
    var mapa = {}, v = { rok: rok, bezi: bezi, mesice: mesice, ted: 0, loni: 0, loniCely: 0, prijmy: 0 };
    stav.transakce.forEach(function (t) {
      var r = +t.datum.slice(0, 4), m = +t.datum.slice(5, 7) - 1;
      if (r !== rok && r !== rok - 1) return;
      if (t.typ === 'prijem' && r === rok) v.prijmy += t.castka;
      if (t.typ !== 'vydaj') return;
      var stejne = t.datum.slice(5) <= hranice;
      if (r === rok) { mesice[m].ted += t.castka; v.ted += t.castka; }
      else { mesice[m].loni += t.castka; v.loniCely += t.castka; if (stejne) v.loni += t.castka; }
      if (r !== rok && !stejne) return;
      rozpad(t).forEach(function (kus) {
        var z = mapa[kus.kat] || (mapa[kus.kat] = { kat: kus.kat, ted: 0, loni: 0 });
        z[r === rok ? 'ted' : 'loni'] += kus.castka;
      });
    });
    v.kategorie = popisKategorie(mapa, 'loni');
    // průměr jen z hotových měsíců, ve kterých už se zapisovalo
    var od = Math.max(prvniMesic(), rok * 12);
    var po = bezi ? rok * 12 + d.getMonth() : rok * 12 + 12;
    var n = Math.max(0, po - od), suma = 0;
    for (var p = od; p < po; p++) suma += mesice[p - rok * 12].ted;
    v.prumer = n ? suma / n : null;
    return v;
  }

  /** Všechny roky, ve kterých jsou výdaje. */
  function roky() {
    var mapa = {};
    stav.transakce.forEach(function (t) {
      if (t.typ === 'vydaj') { var r = +t.datum.slice(0, 4); mapa[r] = (mapa[r] || 0) + t.castka; }
    });
    return Object.keys(mapa).map(function (r) { return { rok: +r, vydaje: mapa[r] }; })
      .sort(function (a, b) { return b.rok - a.rok; });
  }

  /** Ke každému dni měsíce průměrná denní útrata za 7 dní, které jím končí. */
  function klouzavyTyden(rok, mesic) {
    var mapa = {};
    stav.transakce.forEach(function (t) { if (t.typ === 'vydaj') mapa[t.datum] = (mapa[t.datum] || 0) + t.castka; });
    var dni = Math.min(denKonce(rok, mesic), new Date(rok, mesic + 1, 0).getDate()), pole = [];
    for (var d = 1; d <= dni; d++) {
      var s = 0;
      for (var i = 0; i < 7; i++) s += mapa[naISO(new Date(rok, mesic, d - i))] || 0;
      pole.push(s / 7);
    }
    return pole;
  }

  /* ---------- 3.0: limit na den, série, týden v kostce ---------- */

  /** Měsíční strop na útraty: vlastní limit, jinak příjmy toho měsíce, jinak nic. */
  function limitMesice(rok, mesic) {
    var vlastni = Number(stav.nastaveni.mesicniLimit) || 0;
    if (vlastni > 0) return { castka: vlastni, zdroj: 'limit' };
    var prijmy = souhrn(vMesici(rok, mesic)).prijmy;
    if (prijmy > 0) return { castka: prijmy, zdroj: 'prijmy' };
    return null;
  }

  /**
   * Kolik se dá dnes utratit, aby limit vydržel do konce měsíce.
   * Počítá se z toho, co zbývalo ráno, rozděleného na dnešek a zbylé dny.
   */
  function naDnes() {
    var d = new Date();
    var rok = d.getFullYear(), mesic = d.getMonth();
    var limit = limitMesice(rok, mesic);
    if (!limit) return null;
    var dnes = dnesISO();
    var dniVMesici = new Date(rok, mesic + 1, 0).getDate();
    var zbyvaDni = dniVMesici - d.getDate() + 1;            // včetně dneška
    var vMes = vMesici(rok, mesic);
    var predDneskem = souhrn(vMes.filter(function (t) { return t.datum < dnes; })).vydaje;
    var dnesUtraceno = souhrn(vMes.filter(function (t) { return t.datum === dnes; })).vydaje;
    var celkem = souhrn(vMes).vydaje;
    var denni = (limit.castka - predDneskem) / zbyvaDni;
    return {
      limit: limit.castka, zdroj: limit.zdroj,
      denni: denni,                       // dnešní příděl
      zbyvaDnes: denni - dnesUtraceno,    // kolik z něj ještě zbývá
      dnesUtraceno: dnesUtraceno,
      utraceno: celkem,
      zbyva: limit.castka - celkem,
      zbyvaDni: zbyvaDni,
      tempo: d.getDate() / dniVMesici      // kde by „měl“ být ukazatel
    };
  }

  /** Den je „hotový“, když byl uzavřený, nebo v něm je ruční zápis. */
  function denHotovy(iso, uzavrene, rucni) { return !!(uzavrene[iso] || rucni[iso]); }

  /** Kolik dní v řadě je hotových (dnešek se počítá, jen když už je hotový). */
  function serie() {
    var uzavrene = {};
    (stav.nastaveni.uzavreneDny || []).forEach(function (d) { uzavrene[d] = true; });
    var rucni = {};
    stav.transakce.forEach(function (t) { if (!t.imp && !t.zdroj) rucni[t.datum] = true; });
    var d = new Date(); d.setHours(0, 0, 0, 0);
    var dnes = naISO(d);
    var dnesHotovo = denHotovy(dnes, uzavrene, rucni);
    if (!dnesHotovo) d.setDate(d.getDate() - 1);
    var n = 0;
    while (n < 400 && denHotovy(naISO(d), uzavrene, rucni)) { n++; d.setDate(d.getDate() - 1); }
    return { dni: n, dnesHotovo: dnesHotovo, dnesUzavreno: !!uzavrene[dnes], dnesRucne: !!rucni[dnes] };
  }

  function uzavriDen(iso) {
    var n = stav.nastaveni;
    var s = (n.uzavreneDny || []).filter(function (d) { return d !== iso; });
    s.push(iso);
    s.sort();
    n.uzavreneDny = s.slice(-400);
    uloz();
  }

  function zrusUzavreni(iso) {
    var n = stav.nastaveni;
    n.uzavreneDny = (n.uzavreneDny || []).filter(function (d) { return d !== iso; });
    uloz();
  }

  /** Minulý týden (po–ne) proti průměru čtyř týdnů před ním. */
  function minulyTyden() {
    var po = pondeli(new Date()); po.setDate(po.getDate() - 7);
    var ne = new Date(po); ne.setDate(ne.getDate() + 6);
    var od = naISO(po), doKdy = naISO(ne);
    var seznam = stav.transakce.filter(function (t) { return t.datum >= od && t.datum <= doKdy; });
    var s = souhrn(seznam);
    var predtim = [];
    for (var i = 1; i <= 4; i++) {
      var a = new Date(po); a.setDate(a.getDate() - 7 * i);
      var b = new Date(a); b.setDate(b.getDate() + 6);
      predtim.push(souhrnRozsah(naISO(a), naISO(b)).vydaje);
    }
    var nenulove = predtim.filter(function (x) { return x > 0; });
    var prumer = nenulove.length ? nenulove.reduce(function (x, y) { return x + y; }, 0) / nenulove.length : null;
    var kat = podleKategorii(seznam, 'vydaj');
    return {
      od: od, do: doKdy, vydaje: s.vydaje, prijmy: s.prijmy, pocet: s.pocetV,
      prumer: prumer, podil: prumer ? (s.vydaje - prumer) / prumer : null,
      nejKat: kat[0] || null
    };
  }

  global.FData = {
    KLIC: KLIC,
    MESICE: MESICE,
    MESICE_KRATCE: MESICE_KRATCE,
    MESICE_V: MESICE_V,
    nacti: nacti,
    nactiZTextu: nactiZTextu,
    nastavSifru: nastavSifru,
    jeSifrovano: jeSifrovano,
    syrovyTrezor: syrovyTrezor,
    syrovaData: syrovaData,
    zapisTrezor: zapisTrezor,
    smazPlain: smazPlain,
    smazTrezor: smazTrezor,
    zavri: zavri,
    dopisAVycti: dopisAVycti,
    uloz: uloz,
    ulozHned: ulozHned,
    stav: function () { return stav; },
    noveId: noveId,
    naISO: naISO,
    zISO: zISO,
    dnesISO: dnesISO,
    dvojcisli: dvojcisli,
    klicMesice: klicMesice,
    popisDne: popisDne,
    pridejTransakci: pridejTransakci,
    upravTransakci: upravTransakci,
    smazTransakci: smazTransakci,
    najdi: najdi,
    kategorie: kategorie,
    ucet: ucet,
    kategorieTypu: kategorieTypu,
    kategoriePodlePouziti: kategoriePodlePouziti,
    podleObchodu: podleObchodu,
    pravidelnePlatby: pravidelnePlatby,
    srovnaniSMinulym: srovnaniSMinulym,
    hezkyNazev: hezkyNazev,
    serazene: serazene,
    vMesici: vMesici,
    souhrn: souhrn,
    zustatekUctu: zustatekUctu,
    celkovyZustatek: celkovyZustatek,
    podleKategorii: podleKategorii,
    poslednichMesicu: poslednichMesicu,
    kategorieMesicu: kategorieMesicu,
    stavRozpoctu: stavRozpoctu,
    souhrnRozsah: souhrnRozsah,
    souhrnDnes: souhrnDnes,
    souhrnTydne: souhrnTydne,
    limitMesice: limitMesice,
    bezneUcty: bezneUcty,
    klicObchodu: klicObchodu,
    investice: investice,
    vlozeno: vlozeno,
    zapisHodnotu: zapisHodnotu,
    souhrnInvestic: souhrnInvestic,
    vyvojInvestic: vyvojInvestic,
    narust: narust,
    obvyklyMesic: obvyklyMesic,
    stavCile: stavCile,
    moznePresuny: moznePresuny,
    spojPresun: spojPresun,
    mesiceSPrumerem: mesiceSPrumerem,
    srovnaniKategorii: srovnaniKategorii,
    odhadMesice: odhadMesice,
    srovnaniLet: srovnaniLet,
    roky: roky,
    klouzavyTyden: klouzavyTyden,
    naDnes: naDnes,
    serie: serie,
    uzavriDen: uzavriDen,
    zrusUzavreni: zrusUzavreni,
    minulyTyden: minulyTyden,
    trendyKategorii: trendyKategorii,
    sablony: sablony,
    rozpad: rozpad,
    soucetPolozek: soucetPolozek,
    dennitrata: dennitrata,
    kumulativne: kumulativne,
    zustatkyMesicu: zustatkyMesicu,
    podleDneVTydnu: podleDneVTydnu,
    podleUctu: podleUctu,
    ulozFotku: ulozFotku,
    nactiFotku: nactiFotku,
    smazFotku: smazFotku,
    vsechnyFotky: vsechnyFotky,
    prepisFotky: prepisFotky,
    maFotku: maFotku,
    doJsonSFotkami: doJsonSFotkami,
    dopisPravidelne: dopisPravidelne,
    doJson: doJson,
    doCsv: doCsv,
    nactiZalohu: nactiZalohu,
    smazZamcene: smazZamcene,
    zapniUkazku: zapniUkazku,
    vypniUkazku: vypniUkazku,
    jeUkazka: jeUkazka,
    vymazVse: vymazVse
  };

})(window);
