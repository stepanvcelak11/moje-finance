/* ---------------------------------------------------------------
   nacitani.js – platby z e-mailu a poznání přesunů mezi vlastními účty.
   `P` jsou pomocníci z app.js (dialog, hláška, formátování…).
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  global.FNacitani = function (P) {
  var D = global.FData, DEN_MS = 86400000;
  var $ = P.$, naSlys = P.naSlys, esc = P.esc, ik = P.ik, kc = P.kc, cislo = P.cislo, dialog = P.dialog,
    hlaska = P.hlaska, jdi = P.jdi, vykresli = P.vykresli, tvarZaznamu = P.tvarZaznamu;

  function uctyHotovosti() {
    var s = D.stav();
    return D.najdi(s.ucty, 'u-hotovost') || s.ucty.filter(function (u) { return u.ikona === 'hotovost'; })[0] || null;
  }

  /**
   * Je záznam `t` tatáž platba jako načítaný pohyb `p` na účtu `ucet`?
   * U převodu stačí, že sedí jeho strana. `cizi(t)` říká, že záznam nepochází ze stejného zdroje.
   */
  function jeStejnaPlatba(t, p, ucet, ucetNa, cizi) {
    if (Math.abs(t.castka - p.suma) > 0.01 || Math.abs(D.zISO(t.datum) - D.zISO(p.datum)) > 3 * DEN_MS) return false;
    if (p.typ === 'prijem') {
      return t.typ === 'prevod' ? t.ucetDo === ucet && !t.imp2 : t.typ === 'prijem' && t.ucet === ucet && cizi(t);
    }
    if (t.ucet !== ucet || !cizi(t)) return false;
    return t.typ === 'vydaj' || (t.typ === 'prevod' && (!ucetNa || t.ucetDo === ucetNa));
  }

  /** Karta na přehledu: výdaj a příjem, které jsou nejspíš jen přesun mezi účty. */
  function vykresliPresuny() {
    var pary = D.moznePresuny();
    $('karta-presuny').hidden = !pary.length;
    $('tl-presuny-vse').hidden = pary.length < 2;
    $('seznam-presunu').innerHTML = pary.slice(0, 20).map(function (p) {
      return '<div class="presun"><span><b>' + esc(kc(p.z.castka)) + '</b><i>' + esc(D.ucet(p.z.ucet).nazev) + ' → ' +
        esc(D.ucet(p.na.ucet).nazev) + ' · ' + esc(D.popisDne(p.z.datum).split(' · ')[0]) + '</i></span>' +
        '<button class="tl tl-male" data-presun-ne="' + esc(p.z.id) + '">Ne</button>' +
        '<button class="tl tl-male tl-hlavni" data-presun-ano="' + esc(p.z.id) + '">Ano</button></div>';
    }).join('');
  }

  function vyresPresuny(pary, ano) {
    var puvodni = [];
    pary.forEach(function (p) {
      puvodni.push(p);
      if (ano) D.spojPresun(p.z, p.na);
      else { p.z.neniPresun = true; p.na.neniPresun = true; }
    });
    D.ulozHned();
    vykresli();
    hlaska(ano ? 'Zapsáno jako přesun.' : 'Nechávám jako výdaj a příjem.', {
      popis: 'Zpět', fn: function () {
        var s = D.stav();
        puvodni.forEach(function (p) {
          delete p.z.neniPresun; delete p.na.neniPresun;
          if (!ano) return;
          s.transakce = s.transakce.filter(function (t) { return t.id !== p.z.id; });
          s.transakce.push(p.z, p.na);
        });
        D.ulozHned(); vykresli();
      }
    });
  }

  /** Vlastní účty, kam nebo odkud mohl jít přesun. */
  function jineUcty(ucet) {
    return D.stav().ucty.filter(function (u) { return u.id !== ucet && u.ikona !== 'hotovost'; });
  }

  /** Patří platba k některé investici? Buď jste to jednou vybrali, nebo je její název v textu platby. */
  function investicePlatby(klic, text) {
    var nauceno = (D.stav().nastaveni.investicePodleKlice || {})[klic];
    if (klic && nauceno && D.najdi(D.investice(), nauceno)) return nauceno;
    var slova = function (t) { return ' ' + D_bez(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; };
    var kde = slova(text);
    var u = D.investice().filter(function (x) { var n = slova(x.nazev); return n.length >= 5 && kde.indexOf(n) >= 0; })[0];
    return u ? u.id : null;
  }

  /** Zapamatuje si, že platby téhle protistrany jsou vklad do investice; jiná volba to zase zapomene. */
  function zapamatujInvestici(klic, idUctu) {
    if (!klic) return false;
    var n = D.stav().nastaveni, m = n.investicePodleKlice = n.investicePodleKlice || {};
    if (idUctu && D.najdi(D.investice(), idUctu)) { m[klic] = idUctu; return true; }
    delete m[klic];
    return false;
  }

  /** Strany převodu. U příchozí platby patří otisk do `imp2`, `imp` je vždy strana, odkud peníze odešly. */
  function poliPresunu(p, ucet, druhy) {
    return p.typ === 'prijem'
      ? { typ: 'prevod', kat: null, ucet: druhy, ucetDo: ucet, imp: null, imp2: p.otisk }
      : { typ: 'prevod', kat: null, ucet: ucet, ucetDo: druhy, imp: p.otisk };
  }

  /* ---------- platby z e-mailu ---------- */

  var posta = null;   // rozpracovaná dávka

  function zPosty(t) { return String(t.imp || '').indexOf('mail:') === 0; }

  function vezmiDavkuZAdresy() {
    var text = location.hash;
    // pryč z adresy i z historie prohlížeče
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* nevadí */ }
    otevriPostu(text);
  }

  function otevriPostu(text) {
    if (D.jeUkazka()) { hlaska('Nejdřív ukončete ukázku, pak klepněte na odkaz znovu.'); return Promise.resolve(); }
    return global.FPosta.precti(text).then(function (d) {
      if (!D.stav()) return;
      pripravPostu(d, text);
      vykresliPostu();
      $('prekryv-posta').hidden = false;
      $('posta-telo').scrollTop = 0;
    }).catch(function (e) {
      dialog({ titulek: 'Platby se nenačetly', telo: '<p>' + esc(e.message) + '</p>', bezZruseni: true });
    });
  }

  function pripravPostu(d, text) {
    var s = D.stav(), ulozene = s.nastaveni.ucetPosty || {};
    var nehotovost = D.bezneUcty().filter(function (u) { return u.ikona !== 'hotovost' && u.ikona !== 'sporeni'; });
    posta = { d: d, text: text, ucty: {}, rucne: {} };
    d.pohyby.forEach(function (p) {
      [p.ucet, p.na].forEach(function (b) {
        if (!b || posta.ucty[b]) return;
        if (ulozene[b] && D.najdi(s.ucty, ulozene[b])) { posta.ucty[b] = ulozene[b]; return; }
        // nejdřív účet, který má banku v názvu, pak první volný
        var jmeno = D_bez(nazevBanky(b));
        if (jeInvestice(b)) {       // vklad k brokerovi: jen investice stejného jména, jinak založit
          var iv = D.investice().filter(function (x) { return D_bez(x.nazev).indexOf(jmeno) >= 0 || jmeno.indexOf(D_bez(x.nazev)) >= 0; })[0];
          posta.ucty[b] = iv ? iv.id : '+'; return;
        }
        var u = s.ucty.filter(function (x) { return jmeno.length > 2 && D_bez(x.nazev).indexOf(jmeno) >= 0; })[0] ||
          (b === 'hotovost' ? uctyHotovosti() : null) ||
          nehotovost.filter(function (x) { return !Object.keys(posta.ucty).some(function (k) { return posta.ucty[k] === x.id; }); })[0];
        if (!u) {
          // druhá banka a v appce pro ni účet není – nabídne se založení
          posta.ucty[b] = '+'; return;
        }
        posta.ucty[b] = u.id;
      });
      // co jste jednou opravili, má přednost – kromě nákupů rozebraných podle objednávky
      p.klic = global.FObchody.klic({ nazev: p.popis });
      if (p.typ === 'prevod') return;
      var jeKat = function (id) { var k = D.najdi(s.kategorie, id); return !!k && k.typ === p.typ; };
      var nahradni = p.typ === 'vydaj' ? 'k-jine' : 'p-jine';
      var nauceno = s.pravidla[p.klic];
      if (!p.polozky.length) {
        var iv = investicePlatby(p.klic, p.popis);
        if (iv) { p.presun = iv; p.jiste = true; }
      }
      if (!p.jiste && !p.polozky.length && nauceno && jeKat(nauceno)) { p.kat = nauceno; p.jiste = true; }
      if (!jeKat(p.kat)) { p.kat = jeKat(nahradni) ? nahradni : (D.kategorieTypu(p.typ)[0] || {}).id; p.jiste = false; }
      p.polozky.forEach(function (x) { if (!jeKat(x.kat)) x.kat = p.kat; });
    });
    najdiDvojite();
  }

  function D_bez(t) { return global.FObchody.bezDiakritiky(t); }

  /** Co už v appce je: stejný e-mail, nebo stejná částka ±3 dny na stejném účtu. */
  function najdiDvojite() {
    var s = D.stav(), zname = {}, pouzite = {};
    s.transakce.forEach(function (t) { if (t.imp) zname[t.imp] = true; if (t.imp2) zname[t.imp2] = true; });
    posta.d.pohyby.forEach(function (p) {
      p.uz = !!zname[p.otisk];
      p.mozna = null;
      if (!p.uz) {
        p.mozna = s.transakce.filter(function (t) {
          return !pouzite[t.id] && jeStejnaPlatba(t, p, posta.ucty[p.ucet], p.na && posta.ucty[p.na],
            function (q) { return !zPosty(q); });
        })[0] || null;
        if (p.mozna) pouzite[p.mozna.id] = true;
      }
      p.vybrano = !p.uz && !p.mozna;
    });
  }

  /** Dávka značí brokera jako „inv:Název“. */
  function jeInvestice(b) { return b.indexOf('inv:') === 0; }

  function nazevBanky(b) {
    if (jeInvestice(b)) return b.slice(4) || 'Investice';
    return { rb: 'Raiffeisenbank', creditas: 'Creditas', hotovost: 'Hotovost', sporeni: 'Spoření', banka: 'Banka' }[b] || b;
  }

  function radekPosty(p, i) {
    var pod = D.popisDne(p.datum).split(' · ')[0] + ' · ' + nazevBanky(p.ucet), vyber;
    if (p.mozna) pod += ' · podobná platba už tu je';
    if (p.typ === 'prevod') vyber = '<span class="posta-prevod">' + ik('ui-prevod') + ' převod → ' + esc(nazevBanky(p.na)) + '</span>';
    else if (p.polozky.length) {
      vyber = '<span class="posta-polozky">' + p.polozky.map(function (x) {
        return '<span>' + ik(D.kategorie(x.kat).ikona) + esc(x.nazev || D.kategorie(x.kat).nazev) + ' <b>' + esc(cislo(x.castka)) + '</b></span>';
      }).join('') + '</span>';
    } else {
      vyber = '<select class="pole pole-male" data-postakat="' + i + '" aria-label="Kategorie">' +
        D.kategorieTypu(p.typ).map(function (k) {
          return '<option value="' + esc(k.id) + '"' + (k.id === p.kat ? ' selected' : '') + '>' + esc(k.nazev) + '</option>';
        }).join('') + jineUcty(posta.ucty[p.ucet]).map(function (u) {
          return '<option value="__ucet:' + esc(u.id) + '"' + (p.presun === u.id ? ' selected' : '') + '>' +
            (p.typ === 'prijem' ? '↔ přesun z: ' : '↔ přesun na: ') + esc(u.nazev) + '</option>';
        }).join('') + '</select>';
    }
    return '<div class="imp-radek' + (p.vybrano ? '' : ' vypnuto') + '">' +
      '<button class="imp-check" data-postaprepni="' + i + '" aria-label="Zapsat tuto platbu">' + (p.vybrano ? ik('ui-ok') : '') + '</button>' +
      '<span class="imp-text"><span class="imp-popis">' + esc(p.popis) + '</span><span class="imp-pod">' + esc(pod) + '</span></span>' +
      '<span class="imp-castka ' + (p.typ === 'prijem' ? 'prijem' : '') + '">' +
        (p.typ === 'prijem' ? '+' : (p.typ === 'vydaj' ? '−' : '')) + esc(cislo(p.suma)) + '</span>' +
      '<span class="posta-kat">' + vyber + '</span></div>';
  }

  function vykresliPostu() {
    var s = D.stav(), d = posta.d;
    var nove = d.pohyby.filter(function (p) { return !p.uz; });
    var suma = function (typ) {
      return nove.reduce(function (a, p) { return a + (p.typ === typ && p.vybrano && !p.presun ? p.suma : 0); }, 0);
    };
    var html = '<div class="karta imp-souhrn">' +
      (d.od && d.do ? '<div>' + [d.od, d.do].map(function (x) {
        return +x.slice(8) + '. ' + (+x.slice(5, 7)) + '. ' + x.slice(0, 4);
      }).join(' – ') + '</div>' : '') +
      '<div class="posta-suma"><b>−' + esc(kc(Math.round(suma('vydaj')))) + '</b><span>výdaje</span>' +
      '<b class="prijem">+' + esc(kc(Math.round(suma('prijem')))) + '</b><span>příjmy</span></div>' +
      (nove.length < d.pohyby.length ? '<div class="imp-uz">' + (d.pohyby.length - nove.length) + '× už zapsáno dřív, znovu se to nezapíše.</div>' : '') +
      (d.vadne ? '<div class="imp-chyba">' + d.vadne + '× se platba nedala přečíst a chybí tu.</div>' : '') +
      Object.keys(posta.ucty).map(function (b) {
        return '<label class="radek-pole"><span>' + esc(nazevBanky(b)) + ' je účet</span><select class="pole pole-male" data-postaucet="' + esc(b) + '">' +
          s.ucty.map(function (u) {
            return '<option value="' + esc(u.id) + '"' + (u.id === posta.ucty[b] ? ' selected' : '') + '>' + esc(u.nazev) + '</option>';
          }).join('') + '<option value="+"' + (posta.ucty[b] === '+' ? ' selected' : '') + '>+ založit účet ' + esc(nazevBanky(b)) + '</option></select></label>';
      }).join('') + '</div>';
    if (!s.transakce.length && !(global.matchMedia && global.matchMedia('(display-mode: standalone)').matches)) {
      html += '<div class="karta posta-jinde"><p>Otevřelo se to v prohlížeči a žádné platby tu nejsou. Jestli máte appku na ploše, ' +
        'zkopírujte odkaz a vložte ho tam: <b>Víc → Platby z e-mailu</b>.</p>' +
        '<button class="tl tl-siroke" id="posta-kopiruj">Zkopírovat odkaz</button></div>';
    }
    [['Mrkněte na to', function (p) { return !p.mozna && p.typ !== 'prevod' && !p.jiste; }],
      ['Roztříděno', function (p) { return !p.mozna && (p.typ === 'prevod' || p.jiste); }],
      ['Možná už zapsané', function (p) { return !!p.mozna; }]].forEach(function (sk) {
      var r = [];
      d.pohyby.forEach(function (p, i) { if (!p.uz && sk[1](p)) r.push(radekPosty(p, i)); });
      if (r.length) html += '<div class="den-nadpis"><span>' + sk[0] + ' (' + r.length + ')</span></div><div class="skupina-karta">' + r.join('') + '</div>';
    });
    if (!nove.length) html += '<p class="prazdno">Všechno z téhle dávky už v appce je.</p>';
    $('posta-telo').innerHTML = html;
    var n = nove.filter(function (p) { return p.vybrano; }).length;
    $('posta-zapsat').textContent = n ? 'Zapsat ' + n + ' ' + tvarZaznamu(n) : 'Není co zapsat';
    $('posta-zapsat').disabled = !n;
  }

  function zapisPostu() {
    var s = D.stav(), pryc = [];
    var vybrane = posta.d.pohyby.filter(function (p) { return p.vybrano && !p.uz; });
    if (!vybrane.length) return;
    Object.keys(posta.ucty).forEach(function (b) {
      if (posta.ucty[b] !== '+') return;
      var u = { id: D.noveId('u'), nazev: nazevBanky(b), ikona: 'banka', pocatek: 0, barva: s.ucty.length % 8 + 1 };
      if (jeInvestice(b)) { u.investice = true; u.jenOdhad = true; u.ikona = 'ui-grafy'; u.hodnoty = []; }
      s.ucty.push(u); posta.ucty[b] = u.id;
    });
    vybrane.forEach(function (p) {
      var prevod = p.typ === 'prevod';
      if (prevod && posta.ucty[p.ucet] === posta.ucty[p.na]) return;   // oba konce na jednom účtu = nic se nestalo
      pryc.push(D.pridejTransakci(Object.assign({
        datum: p.datum, castka: p.suma, typ: p.typ, kat: prevod ? null
          : (p.polozky.length ? p.polozky.reduce(function (a, x) { return x.castka > a.castka ? x : a; }).kat : p.kat),
        ucet: posta.ucty[p.ucet], ucetDo: prevod ? posta.ucty[p.na] : null, pozn: p.popis,
        polozky: p.polozky.length ? p.polozky : null, imp: p.otisk, klic: p.klic || null
      }, p.presun && p.presun !== posta.ucty[p.ucet] ? poliPresunu(p, posta.ucty[p.ucet], p.presun) : {})).id);
    });
    Object.keys(posta.rucne).forEach(function (k) { if (k) s.pravidla[k] = posta.rucne[k]; });
    s.nastaveni.ucetPosty = Object.assign({}, s.nastaveni.ucetPosty, posta.ucty);
    s.nastaveni.posledniPosta = D.dnesISO();
    D.ulozHned();
    var nej = vybrane.reduce(function (a, p) { return p.datum > a ? p.datum : a; }, '');
    P.ukazMesic(+nej.slice(0, 4), +nej.slice(5, 7) - 1);
    zavriPostu();
    jdi('prehled');
    hlaska('Zapsáno ' + pryc.length + ' ' + tvarZaznamu(pryc.length), {
      popis: 'Zpět', fn: function () { pryc.forEach(D.smazTransakci); D.ulozHned(); vykresli(); hlaska('Vráceno.'); }
    });
  }

  function zavriPostu() { $('prekryv-posta').hidden = true; posta = null; }

  function zapojPostu() {
    global.addEventListener('hashchange', function () {
      // zamčená appka si odkaz nechá a vezme ho po odemčení
      if (D.stav() && $('zamek').hidden && global.FPosta.jeDavka(location.hash)) vezmiDavkuZAdresy();
    });
    naSlys($('tl-posta'), 'click', function () {
      var rucne = function () {
        dialog({
          titulek: 'Vložit odkaz', zamer: true, ano: 'Načíst',
          telo: '<p>Podržte prst v poli a dejte Vložit.</p><input class="pole" id="d-davka" autocomplete="off" placeholder="https://…#davka=…">',
          potvrd: function () { var v = $('d-davka').value; setTimeout(function () { otevriPostu(v); }, 0); return true; }
        });
      };
      if (!navigator.clipboard || !navigator.clipboard.readText) { rucne(); return; }
      navigator.clipboard.readText().then(function (t) {
        if (global.FPosta.jeDavka(t)) otevriPostu(t); else rucne();
      }, rucne);
    });
    naSlys($('posta-zavrit'), 'click', zavriPostu);
    naSlys($('posta-zapsat'), 'click', function () { if (posta) zapisPostu(); });
    naSlys($('posta-telo'), 'click', function (e) {
      if (!posta) return;
      var b = e.target.closest('[data-postaprepni]');
      if (b) {
        var p = posta.d.pohyby[Number(b.getAttribute('data-postaprepni'))];
        p.vybrano = !p.vybrano; vykresliPostu(); return;
      }
      if (e.target.closest('#posta-kopiruj')) {
        navigator.clipboard.writeText(location.origin + location.pathname + posta.text.replace(/^[^#]*/, '')).then(
          function () { hlaska('Zkopírováno.'); }, function () { hlaska('Zkopírujte prosím odkaz z původní zprávy.'); });
      }
    });
    naSlys($('posta-telo'), 'change', function (e) {
      if (!posta) return;
      var i = e.target.getAttribute('data-postakat'), b = e.target.getAttribute('data-postaucet');
      if (i !== null) {
        var p = posta.d.pohyby[Number(i)];
        if (e.target.value.indexOf('__ucet:') === 0) {
          p.presun = e.target.value.slice(7); p.jiste = true; zapamatujInvestici(p.klic, p.presun); vykresliPostu(); return;
        }
        p.presun = null;
        zapamatujInvestici(p.klic, null);
        posta.rucne[p.klic] = e.target.value;
        // stejný obchod v dávce se srovná taky
        posta.d.pohyby.forEach(function (x) {
          if (x === p || (p.klic && x.klic === p.klic && x.typ === p.typ && !x.polozky.length)) { x.kat = e.target.value; x.jiste = true; }
        });
      } else if (b !== null) { posta.ucty[b] = e.target.value; najdiDvojite(); } else return;
      vykresliPostu();
    });
  }

  return {
    zapoj: zapojPostu,
    vykresliPresuny: vykresliPresuny, vyresPresuny: vyresPresuny,
    zavriPostu: zavriPostu,
    vezmiDavkuZAdresy: vezmiDavkuZAdresy
  };
  };
})(window);
