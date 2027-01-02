/* ---------------------------------------------------------------
   prehledy.js – karty na Přehledu (shrnutí, výhled, hlídač, záloha),
   jejich zapínání, štítky a dluhy. Výpočty jsou v rozbory.js.
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  var P = null;
  function D() { return global.FData; }
  function R() { return global.FRozbory; }
  function kc(c) { return P.esc(P.kc(Math.round(c))); }
  function den(iso) { return +iso.slice(8) + '. ' + (+iso.slice(5, 7)) + '.'; }

  /* ---------- které karty jsou vidět ---------- */

  // [id karty, název, zapnuto od začátku]
  var KARTY = [
    ['rychle-pas', 'Rychle zapsat', true], ['karta-vyhled', 'Co ještě přijde', true], ['karta-hlidac', 'Všimněte si', true],
    ['karta-grafy', 'Grafy', true], ['karta-kategorie', 'Kam šly peníze', true], ['karta-plany', 'Plány', true], ['karta-rozpocty', 'Rozpočty', true],
    ['karta-pohyby', 'Poslední pohyby', true], ['karta-predplatne', 'Pravidelně odchází', false],
    ['karta-obchody', 'Kde nejvíc utrácíte', false], ['karta-tyden', 'Minulý týden', false], ['karta-dnesek', 'Série zapsaných dní', false]
  ];

  function jeZapnuta(k) {
    var v = (D().stav().nastaveni.karty || {})[k[0]];
    return v === undefined ? k[2] : v;
  }

  function dialogKaret() {
    P.dialog({
      titulek: 'Co chcete na Přehledu', ano: 'Uložit',
      telo: KARTY.map(function (k, i) {
        return '<label class="navyk-radek navyk-prepinac karta-volba"><span>' + P.esc(k[1]) + '</span>' +
          '<input type="checkbox" class="prepinac-pole" data-karta="' + i + '"' + (jeZapnuta(k) ? ' checked' : '') + '></label>';
      }).join(''),
      potvrd: function () {
        var n = D().stav().nastaveni; n.karty = {};
        P.vse('[data-karta]').forEach(function (e) { n.karty[KARTY[+e.getAttribute('data-karta')][0]] = e.checked; });
        D().ulozHned(); P.hlaska('Uloženo.');
        return true;
      }
    });
  }

  /* ---------- měsíc v pár větách ---------- */

  function vety(rok, mesic) {
    var s = D().srovnaniKategorii(rok, mesic), m = D().souhrn(D().vMesici(rok, mesic)), v = [];
    if (!m.vydaje && !m.prijmy) return v;
    var ted = new Date(), bezi = ted.getFullYear() === rok && ted.getMonth() === mesic;
    var r = s.soucet.ted - s.soucet.prumer;
    v.push((bezi ? 'Zatím odešlo <b>' : 'Odešlo <b>') + kc(m.vydaje) + '</b>' + (!s.mesicu ? '.'
      : Math.abs(r) < s.soucet.prumer * 0.03 ? ', což je jako obvykle.'
        : ', o <b>' + kc(Math.abs(r)) + '</b> ' + (r > 0 ? 'víc' : 'míň') + ' než obvykle' + (bezi ? ' touhle dobou.' : '.')));
    if (m.prijmy && !bezi) {
      v.push(m.rozdil >= 0 ? 'Z příjmů zbylo <b>' + kc(m.rozdil) + '</b> (' + Math.round(m.rozdil / m.prijmy * 100) + ' %).'
        : 'Výdaje byly o <b>' + kc(-m.rozdil) + '</b> vyšší než příjmy.');
    }
    if (s.mesicu) {
      var podle = s.kategorie.map(function (k) { return { nazev: k.nazev, r: k.ted - k.prumer }; }).sort(function (a, b) { return b.r - a.r; });
      var nej = podle[0], nejm = podle[podle.length - 1];
      if (nej && nej.r >= 200) v.push('Nejvíc navíc šlo na <b>' + P.esc(nej.nazev) + '</b> (+' + kc(nej.r) + ').');
      if (nejm && nejm.r <= -200) v.push('Naopak ubylo v <b>' + P.esc(nejm.nazev) + '</b> (−' + kc(-nejm.r) + ').');
    }
    var velka = D().vMesici(rok, mesic).filter(function (t) { return t.typ === 'vydaj'; }).reduce(function (a, t) { return !a || t.castka > a.castka ? t : a; }, null);
    if (velka && velka.castka > m.vydaje * 0.1) {
      v.push('Největší platba: <b>' + P.esc(velka.pozn ? D().hezkyNazev(velka.pozn) : D().kategorie(velka.kat).nazev) + '</b>, ' + kc(velka.castka) + ' (' + den(velka.datum) + ').');
    }
    return v;
  }

  function vetyHtml(v) { return '<ul class="vety">' + v.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; }

  function vykresliGrafShrnuti(rok, mesic) {
    var v = vety(rok, mesic);
    P.$('karta-graf-shrnuti').hidden = !v.length;
    P.$('graf-shrnuti').innerHTML = vetyHtml(v);
  }

  /** Prvních deset dní nového měsíce: jak dopadl ten minulý. */
  function vykresliShrnuti() {
    var d = new Date(), m = new Date(d.getFullYear(), d.getMonth() - 1, 1), klic = D().klicMesice(m.getFullYear(), m.getMonth());
    var v = d.getDate() <= 10 && D().stav().nastaveni.shrnutiSkryto !== klic ? vety(m.getFullYear(), m.getMonth()) : [];
    P.$('karta-shrnuti').hidden = !v.length;
    P.$('shrnuti-nadpis').textContent = D().MESICE[m.getMonth()] + ' v kostce';
    P.$('shrnuti-obsah').innerHTML = vetyHtml(v);
    P.$('tl-shrnuti-pryc').setAttribute('data-mesic', klic);
  }

  /* ---------- výhled ---------- */

  function vykresliVyhled() {
    var v = R().vyhled();
    P.$('karta-vyhled').hidden = !v.platby.length && !v.vyplata;
    if (P.$('karta-vyhled').hidden) return;
    P.$('vyhled-nadpis').textContent = v.vyplata ? 'Do výplaty' : 'Do konce měsíce';
    var html = '';
    if (v.zustatek > 0) {
      html += v.zbude >= 0
        ? '<div class="vyhled-cislo">' + kc(v.zbude) + '<i>zbude po platbách, které ještě přijdou</i></div>' +
          '<p class="graf-pod">To je <b>' + kc(Math.floor(v.zbude / v.dni)) + '</b> na den, ' +
          (v.vyplata ? 'výplatu čekám ' + den(v.vyplata) : 'do ' + den(v.konec)) + '</p>'
        : '<div class="vyhled-cislo">' + kc(-v.zbude) + '<i>bude chybět, až odejdou čekající platby</i></div>';
    }
    if (v.platby.length) {
      html += '<div class="vyhled-platby">' + v.platby.slice(0, 5).map(function (p) {
        return '<div><span>' + den(p.datum) + '</span><span>' + P.esc(p.nazev) + '</span><b>' + kc(p.castka) + '</b></div>';
      }).join('') + (v.platby.length > 5 ? '<div><span></span><span>a další ' + (v.platby.length - 5) + '</span><b></b></div>' : '') +
        '<div class="vyhled-soucet"><span></span><span>Celkem</span><b>' + kc(v.soucet) + '</b></div></div>';
    } else html += '<p class="graf-pod">Žádnou pravidelnou platbu do té doby nečekám.</p>';
    P.$('vyhled-obsah').innerHTML = html;
  }

  /* ---------- hlídač ---------- */

  function textUpozorneni(x) {
    var n = P.esc(x.p ? x.p.nazev : D().hezkyNazev(x.t.pozn));
    if (x.druh === 'dvakrat') return '<b>' + n + '</b>: ' + kc(x.t.castka) + ' odešlo dvakrát (' + den(x.t2.datum) + ' a ' + den(x.t.datum) + '). Není to omyl?';
    if (x.druh === 'moc') return '<b>' + n + '</b> ' + den(x.t.datum) + ': ' + kc(x.t.castka) + ', obvykle tam platíte kolem ' + kc(x.obvykle) + '.';
    if (x.druh === 'zdrazeni') return '<b>' + n + '</b> je dražší o ' + kc(x.rozdil) + ', teď stojí ' + kc(x.p.posledni.castka) + '. Za rok je to ' + kc(x.rozdil * 12) + ' navíc.';
    return 'Nová pravidelná platba: <b>' + n + '</b>, ' + kc(x.p.castka) + ' měsíčně (' + kc(x.p.castka * 12) + ' za rok).';
  }

  function vykresliHlidac() {
    var v = R().hlidac();
    P.$('karta-hlidac').hidden = !v.length;
    P.$('hlidac-obsah').innerHTML = v.slice(0, 3).map(function (x) {
      var t = x.t || x.p.posledni;
      return '<div class="upozorneni"><button class="upozorneni-text" data-transakce="' + P.esc(t.id) + '">' + textUpozorneni(x) + '</button>' +
        '<button class="smaz-x" data-skryj="' + P.esc(x.id) + '" aria-label="Skrýt">' + P.ik('ui-zavrit') + '</button></div>';
    }).join('') + (v.length > 3 ? '<p class="graf-pod">a ještě ' + (v.length - 3) + '</p>' : '');
  }

  /* ---------- záloha ---------- */

  function dniOdZalohy() {
    var n = D().stav().nastaveni, od = n.posledniZaloha || n.vytvoreno;
    return od ? Math.round((D().zISO(D().dnesISO()) - D().zISO(od)) / 86400000) : 999;
  }

  function vykresliZalohu() {
    var n = D().stav().nastaveni;
    var ukaz = D().stav().transakce.length >= 10 && dniOdZalohy() >= 30 && !(n.zalohaOdlozena > D().dnesISO());
    P.$('karta-zaloha').hidden = !ukaz;
    P.$('zaloha-text').innerHTML = n.posledniZaloha
      ? 'Poslední záloha je <b>' + dniOdZalohy() + ' dní</b> stará. Data jsou jen v tomhle telefonu.'
      : 'Ještě nemáte <b>žádnou zálohu</b>. Data jsou jen v tomhle telefonu.';
  }

  /** Nabídka Sdílet (Disk, Soubory, e-mail…); kde není, soubor se stáhne. */
  function zalohuj() {
    if (D().jeUkazka()) { P.hlaska('Nejdřív ukončete ukázku.'); return; }
    D().doJsonSFotkami().catch(function () { return D().doJson(); }).then(function (json) {
      var nazev = 'moje-finance-' + D().dnesISO() + '.json', soubor = null;
      function hotovo(text) {
        var n = D().stav().nastaveni;
        n.posledniZaloha = D().dnesISO(); delete n.zalohaOdlozena;
        D().ulozHned(); P.vykresli(); P.hlaska(text);
      }
      function stahni() { if (P.stahni(nazev, json, 'application/json')) hotovo('Záloha stažena.'); }
      try { soubor = new File([json], nazev, { type: 'application/json' }); } catch (e) { /* starý prohlížeč */ }
      if (!soubor || !navigator.canShare || !navigator.canShare({ files: [soubor] })) { stahni(); return; }
      navigator.share({ files: [soubor], title: nazev }).then(function () { hotovo('Záloha předána.'); }, function (e) {
        if (e && e.name === 'AbortError') return;      // zavřeno bez výběru = žádná záloha
        stahni();
      });
    });
  }

  /* ---------- štítky ---------- */

  function naplnStitky() {
    P.$('seznam-stitku').innerHTML = R().stitky().map(function (s) { return '<option value="' + P.esc(s.nazev) + '">'; }).join('');
    P.$('seznam-lidi').innerHTML = R().dluhy().map(function (d) { return '<option value="' + P.esc(d.kdo) + '">'; }).join('');
  }

  function vykresliStitky() {
    var s = R().stitky();
    P.$('karta-stitky').hidden = !s.length;
    P.$('graf-stitky').innerHTML = s.map(function (x) {
      return '<button class="stitek-radek" data-stitek="' + P.esc(x.nazev) + '"><span><b>' + P.esc(x.nazev) + '</b><i>' + den(x.od) + ' ' + x.od.slice(0, 4) +
        (x.do === x.od ? '' : ' – ' + den(x.do) + ' ' + x.do.slice(0, 4)) + ' · ' + x.pocet + '×</i></span><b>' + kc(x.vydaje) + '</b></button>';
    }).join('');
  }

  /** Označí právě zobrazené záznamy, volitelně jen v rozmezí dnů (výlet, dovolená). */
  function dialogStitku(seznam) {
    var z = seznam.filter(function (t) { return t.typ !== 'prevod'; });
    if (!z.length) { P.hlaska('Není co označit.'); return; }
    naplnStitky();
    var dny = z.map(function (t) { return t.datum; }).sort();
    P.dialog({
      titulek: 'Označit štítkem', zamer: true, ano: 'Označit',
      telo: '<p>Štítek dostanou zobrazené platby v tomhle rozmezí. Kategorie jim zůstanou.</p>' +
        '<label>Štítek</label><input class="pole" id="d-stitek" maxlength="30" list="seznam-stitku" placeholder="např. Chorvatsko 2027">' +
        '<label>Od</label><input class="pole" type="date" id="d-od" value="' + dny[0] + '">' +
        '<label>Do</label><input class="pole" type="date" id="d-do" value="' + dny[dny.length - 1] + '">',
      potvrd: function () {
        var n = P.$('d-stitek').value.trim(), od = P.$('d-od').value, doKdy = P.$('d-do').value;
        if (!n) { P.hlaska('Napište štítek.'); return false; }
        var v = z.filter(function (t) { return (!od || t.datum >= od) && (!doKdy || t.datum <= doKdy); });
        if (!v.length) { P.hlaska('V tomhle rozmezí nic není.'); return false; }
        var stare = v.map(function (t) { return t.stitek; });
        v.forEach(function (t) { t.stitek = n; });
        D().ulozHned();
        P.hlaska('Označeno: ' + v.length + '×', { popis: 'Zpět', fn: function () {
          v.forEach(function (t, i) { if (stare[i]) t.stitek = stare[i]; else delete t.stitek; });
          D().ulozHned(); P.vykresli();
        } });
        return true;
      }
    });
  }

  /* ---------- dluhy ---------- */

  function dluhyHtml() {
    var v = R().dluhy();
    return '<div class="karta"><div class="karta-hlava"><h2>Kdo komu dluží</h2><button class="odkaz" data-novy-dluh>+ Přidat</button></div>' +
      (v.length ? v.map(function (x, i) {
        var mne = x.soucet >= 0;
        return '<button class="stitek-radek" data-dluh="' + i + '"><span><b>' + P.esc(x.kdo) + '</b><i>' + (Math.round(x.soucet) === 0 ? 'vyrovnáno' : mne ? 'má vrátit vám' : 'máte vrátit vy') +
          ' · ' + x.zaznamy.length + '×</i></span><b class="' + (mne ? 'prijem' : 'vydaj') + '">' + kc(Math.abs(x.soucet)) + '</b></button>';
      }).join('') : '<p class="napoveda napoveda-nahore">Platili jste i za někoho? U výdaje v podrobnostech vyplňte, kdo vám má kolik vrátit.</p>') + '</div>';
  }

  function dialogNovyDluh() {
    naplnStitky();
    P.dialog({
      titulek: 'Nový dluh', zamer: true, ano: 'Uložit',
      telo: '<label>Kdo</label><input class="pole" id="d-kdo" maxlength="30" list="seznam-lidi">' +
        '<label>Směr</label><select class="pole" id="d-smer"><option value="1">má vrátit mně</option><option value="-1">mám vrátit já</option></select>' +
        '<label>Kolik (' + P.esc(P.mena()) + ')</label><input class="pole" id="d-kolik" inputmode="decimal">' +
        '<label>Za co (nemusí být)</label><input class="pole" id="d-zaco" maxlength="40">',
      potvrd: function () {
        var kdo = P.$('d-kdo').value.trim(), c = P.castka(P.$('d-kolik').value);
        if (!kdo || !(c > 0)) { P.hlaska('Vyplňte jméno a částku.'); return false; }
        D().stav().dluhy.push({ id: D().noveId('d'), kdo: kdo, castka: c * Number(P.$('d-smer').value), pozn: P.$('d-zaco').value.trim(), datum: D().dnesISO() });
        D().ulozHned(); P.hlaska('Uloženo.');
        return true;
      }
    });
  }

  function dialogDluhu(x) {
    P.dialog({
      titulek: x.kdo, ano: 'Vyrovnáno', ne: 'Zavřít',
      telo: '<div class="vyhled-platby">' + x.zaznamy.map(function (z) {
        return '<div><span>' + den(z.datum) + '</span><span>' + P.esc(z.popis) + '</span><b>' + (z.castka < 0 ? '−' : '') + kc(Math.abs(z.castka)) + '</b></div>';
      }).join('') + '</div><p class="napoveda">Vyrovnáním dluh zmizí ze seznamu. Peníze, které vám přijdou na účet, se zapíšou zvlášť jako příjem.</p>',
      potvrd: function () {
        x.zaznamy.forEach(function (z) { z.zdroj.vraceno = D().dnesISO(); });
        D().ulozHned();
        P.hlaska('Vyrovnáno.', { popis: 'Zpět', fn: function () {
          x.zaznamy.forEach(function (z) { delete z.zdroj.vraceno; }); D().ulozHned(); P.vykresli();
        } });
        return true;
      }
    });
  }

  /* ---------- napojení ---------- */

  function vykresli() {
    KARTY.forEach(function (k) { P.$(k[0]).classList.toggle('nechci', !jeZapnuta(k)); });
    P.$('tl-karty').hidden = !D().stav().transakce.length;
    vykresliShrnuti(); vykresliVyhled(); vykresliHlidac(); vykresliZalohu();
  }

  function zapoj(pomocnici) {
    P = pomocnici;
    P.naSlys(P.$('tl-karty'), 'click', dialogKaret);
    P.naSlys(P.$('tl-shrnuti-pryc'), 'click', function () {
      D().stav().nastaveni.shrnutiSkryto = this.getAttribute('data-mesic'); D().ulozHned(); P.vykresli();
    });
    P.naSlys(P.$('hlidac-obsah'), 'click', function (e) {
      var b = e.target.closest('[data-skryj]');
      if (!b) return;
      var n = D().stav().nastaveni;
      n.hlidacSkryto = n.hlidacSkryto || {}; n.hlidacSkryto[b.getAttribute('data-skryj')] = 1;
      D().ulozHned(); P.vykresli();
    });
    P.naSlys(P.$('tl-zaloha-ted'), 'click', zalohuj);
    P.naSlys(P.$('tl-zaloha'), 'click', zalohuj);
    P.naSlys(P.$('tl-zaloha-pozdeji'), 'click', function () {
      var d = new Date(); d.setDate(d.getDate() + 7);
      D().stav().nastaveni.zalohaOdlozena = D().naISO(d); D().ulozHned(); P.vykresli();
    });
    P.naSlys(P.$('graf-stitky'), 'click', function (e) {
      var b = e.target.closest('[data-stitek]');
      if (b) P.ukazStitek(b.getAttribute('data-stitek'));
    });
    P.naSlys(P.$('majetek-plany'), 'click', function (e) {
      if (e.target.closest('[data-novy-dluh]')) { dialogNovyDluh(); return; }
      var b = e.target.closest('[data-dluh]');
      if (b) dialogDluhu(R().dluhy()[+b.getAttribute('data-dluh')]);
    });
    // ať prohlížeč data sám nemaže, když dochází místo
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* nevadí */ });
  }

  global.FPrehledy = { zapoj: zapoj, vykresli: vykresli, vykresliGrafShrnuti: vykresliGrafShrnuti, vykresliStitky: vykresliStitky,
    naplnStitky: naplnStitky, dialogStitku: dialogStitku, dluhyHtml: dluhyHtml };
})(window);
