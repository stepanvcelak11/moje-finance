/* ---------------------------------------------------------------
   nacitani.js – načítání plateb: výpis z banky, platby z e-mailu
   a poznání přesunů mezi vlastními účty.
   `P` jsou pomocníci z app.js (dialog, hláška, formátování…).
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  global.FNacitani = function (P) {
  var D = global.FData, G = global.FGrafy, DEN_MS = 86400000;
  var $ = P.$, vse = P.vse, naSlys = P.naSlys, esc = P.esc, ik = P.ik, kc = P.kc, cislo = P.cislo, mena = P.mena,
    dialog = P.dialog, zavriDialog = P.zavriDialog, hlaska = P.hlaska, jdi = P.jdi, vykresli = P.vykresli,
    parsujCastku = P.castka, tvarZaznamu = P.tvarZaznamu;

  /* =================================================================
     VÝPIS Z BANKY
     Soubor → rozbor (FImport) → kontrola v seznamu → zápis.
     Opravená kategorie platí hned pro všechny řádky téhož obchodu
     a appka si ji zapamatuje na příští výpis.
     ================================================================= */

  var imp = null;
  var vyberImport = null;   // index řádku, kterému se právě vybírá kategorie

  function tvarPohybu(n) {
    if (n === 1) return 'pohyb';
    if (n >= 2 && n <= 4) return 'pohyby';
    return 'pohybů';
  }

  /** Účet, kam výpis nejspíš patří: minule použitý, jinak první „kartový“. */
  function vychoziUcetImportu() {
    var s = D.stav();
    var minule = s.nastaveni.importUcet;
    if (minule && D.najdi(s.ucty, minule)) return minule;
    var karta = D.bezneUcty().filter(function (u) { return u.ikona === 'karta' || u.ikona === 'banka'; })[0];
    return (karta || D.bezneUcty().filter(function (u) { return u.ikona !== 'hotovost'; })[0] || s.ucty[0]).id;
  }

  function uctyHotovosti() {
    var s = D.stav();
    var h = D.najdi(s.ucty, 'u-hotovost') ||
      s.ucty.filter(function (u) { return u.ikona === 'hotovost'; })[0];
    return h && h.id !== imp.ucet ? h : null;
  }

  function otevriImport() {
    imp = { ucet: vychoziUcetImportu(), vynucene: null, nauceno: {}, banka: D.stav().nastaveni.banka || null };
    vykresliImportUvod();
    $('prekryv-import').hidden = false;
  }

  function zavriImport() {
    $('prekryv-import').hidden = true;
    imp = null;
  }

  // Kde export v bankovnictví obvykle je. Menu se u bank mění, proto „obvykle“.
  var BANKY = [
    ['fio', 'Fio', 'Internetbanking → Pohyby na účtu → dole <b>Export</b> → CSV (nebo GPC).'],
    ['cs', 'Česká spořitelna', 'George → účet → Transakce → <b>Export</b> (ikona stažení) → CSV nebo Excel.'],
    ['kb', 'Komerční banka', 'Internetové bankovnictví → účet → Historie transakcí → <b>Export</b> → CSV.'],
    ['csob', 'ČSOB', 'Internetbanking → Pohyby na účtu → <b>Export</b> → CSV.'],
    ['rb', 'Raiffeisen', 'Online banking → Pohyby na účtu → <b>Exportovat</b> → CSV.'],
    ['air', 'Air Bank', 'Internetové bankovnictví → Historie plateb → <b>Exportovat</b> → CSV.'],
    ['mbank', 'mBank', 'Historie transakcí → <b>Stáhnout</b> → CSV.'],
    ['moneta', 'Moneta', 'Internet Banka → Historie → <b>Export</b> → CSV nebo Excel.'],
    ['uni', 'UniCredit', 'Online banking → Pohyby → <b>Export</b> → CSV.'],
    ['partners', 'Partners, Creditas', 'Pohyby na účtu → <b>Export</b> → CSV nebo Excel.'],
    ['revolut', 'Revolut', 'Aplikace → účet → ⋯ → <b>Výpis</b> (Statement) → Excel/CSV → období.'],
    ['n26', 'N26, Wise', 'Web nebo aplikace → <b>Výpisy</b> (Statements) → CSV.'],
    ['jina', 'Jiná', 'Hledejte <b>Export</b>, <b>Stáhnout</b> nebo <b>Výpis pohybů</b>. Bere se CSV, Excel (.xlsx) a GPC.']
  ];

  function vykresliImportUvod(chyba) {
    $('import-pata').hidden = true;
    var ucty = D.stav().ucty;
    $('import-telo').innerHTML =
      (chyba ? '<div class="karta imp-souhrn"><div class="imp-chyba">' + esc(chyba) + '</div></div>' : '') +
      '<div class="imp-kroky">' +
        '<div class="imp-krok"><b>1</b><span>V internetovém bankovnictví otevřete pohyby na účtu a dejte ' +
          '<i>Export</i> nebo <i>Stáhnout</i> → <b>CSV</b> (bere se i Excel .xlsx a GPC). Níž vyberte banku a řeknu vám, kde to obvykle je.</span></div>' +
        '<div class="imp-krok"><b>2</b><span>Tady soubor vyberte. Appka pohyby sama roztřídí do kategorií a ukáže vám je ke kontrole.</span></div>' +
        '<div class="imp-krok"><b>3</b><span>Co opravíte, si zapamatuje. Příště už jen potvrdíte.</span></div>' +
      '</div>' +
      '<div class="skupina-nadpis">Vaše banka</div>' +
      '<div class="chipy chipy-obal banky">' + BANKY.map(function (b) {
        return '<button class="chip' + (imp.banka === b[0] ? ' chip-akt' : '') + '" data-impbanka="' + b[0] + '">' +
          esc(b[1]) + '</button>';
      }).join('') + '</div>' +
      (imp.banka ? '<p class="banka-rada">Obvykle: ' + BANKY.filter(function (b) { return b[0] === imp.banka; })[0][2] +
        '<br><span>Menu se občas mění – když to nesedí, hledejte slovo Export.</span></p>' : '') +
      '<div class="skupina-nadpis" style="margin-top:14px">Do kterého účtu</div>' +
      '<div class="chipy chipy-obal">' + ucty.map(function (u) {
        return '<button class="chip' + (u.id === imp.ucet ? ' chip-akt' : '') + '" data-impucet="' +
          esc(u.id) + '">' + ik(u.ikona) + esc(u.nazev) + '</button>';
      }).join('') + '</div>' +
      '<button class="tl tl-hlavni tl-siroke tl-radek" id="import-vybrat">' + ik('ui-nahrat') +
        ' Vybrat soubor s výpisem</button>' +
      '<p class="napoveda">Soubor se čte jen tady v telefonu, nikam se neposílá. Stejný výpis můžete ' +
        'načíst klidně znovu – co už v appce je, se podruhé nezapíše.</p>';
  }

  function nactiSouborVypisu(soubor) {
    var ctecka = new FileReader();
    ctecka.onload = function () {
      if (!imp) return;
      imp.nazev = soubor.name;
      global.FImport.prectiSoubor(ctecka.result).then(function (v) {
        if (!imp) return;
        imp.text = v.text;
        imp.format = v.format;
        imp.vynucene = null;
        // stejný typ souboru jako minule = stejný účet (Raiffeisen vs. Creditas se nepomíchají)
        imp.podpis = podpisVypisu(v.text, v.format);
        var zname = D.stav().nastaveni.ucetPodleVypisu || {};
        imp.ucetSam = false;
        if (zname[imp.podpis] && D.najdi(D.stav().ucty, zname[imp.podpis])) {
          imp.ucetSam = true;
          imp.ucet = zname[imp.podpis];
        }
        zpracujImport();
      }).catch(function (e) {
        if (!imp) return;
        vykresliImportUvod((e && e.message) || 'Soubor se nepovedlo přečíst.');
      });
    };
    ctecka.onerror = function () { hlaska('Soubor se nepovedlo přečíst.'); };
    ctecka.readAsArrayBuffer(soubor);
  }

  /** Otisk hlavičky souboru – podle něj se pozná, ze kterého účtu výpis je. */
  function podpisVypisu(text, format) {
    var radky = String(text || '').split(/\r?\n/).filter(function (r) { return r.trim(); });
    var prvni = (radky[0] || '').replace(/\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}/g, '').replace(/\s+/g, ' ');
    if (format === 'GPC') prvni = prvni.slice(0, 19);   // druh záznamu + číslo účtu
    return (format || 'CSV') + ':' + prvni.slice(0, 160);
  }

  /** Anonymní kousek výpisu, který jde bez obav poslat k opravě čtečky. */
  function ukazkaVypisu() {
    if (!imp || !imp.text) return;
    var text = global.FImport.anonymizuj(imp.text, 8);
    dialog({
      titulek: 'Anonymní ukázka výpisu',
      telo: '<p>Jména, čísla účtů, symboly, poznámky i zůstatek jsou přepsané na <b>X</b> a <b>0</b>. ' +
        'Zůstalo jen rozložení souboru, data, částky, typy plateb a známé obchody (Lidl, Albert…). ' +
        'Než to pošlete, klidně si to projeďte.</p>' +
        '<textarea class="pole ukazka-pole" id="d-ukazka" readonly></textarea>',
      ano: 'Zkopírovat', ne: 'Zavřít',
      potvrd: function () {
        var pole = $('d-ukazka');
        var hotovo = function () { hlaska('Zkopírováno – vložte to do zprávy.'); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(pole.value).then(hotovo, function () {
            pole.select(); try { document.execCommand('copy'); hotovo(); } catch (e) { hlaska('Označte text a zkopírujte ho ručně.'); }
          });
        } else {
          pole.select(); try { document.execCommand('copy'); hotovo(); } catch (e) { hlaska('Označte text a zkopírujte ho ručně.'); }
        }
        return true;
      }
    });
    $('d-ukazka').value = text;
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

  function zpracujImport() {
    var FI = global.FImport;
    var s = D.stav();
    var r;
    try { r = FI.rozeber(imp.text, imp.vynucene, imp.format); }
    catch (e) { r = { pohyby: [], chyba: 'Tomuhle souboru nerozumím.', hlavicka: [] }; }
    imp.rozbor = r;

    var hotovost = uctyHotovosti();
    FI.zatrid(r.pohyby, s.pravidla, function (id, typ) {
      var k = D.najdi(s.kategorie, id);
      return !!k && k.typ === typ;
    }, hotovost ? hotovost.id : null);
    r.pohyby.forEach(function (p) {
      var inv = p.prevod ? null : investicePlatby(p.klic, p.nazev + ' ' + p.popis + ' ' + p.zprava);
      if (inv) { p.presun = inv; p.kat = null; }
    });
    FI.otisky(r.pohyby);

    // co už v appce je: stejný otisk = stejný řádek ze staršího výpisu
    var zname = {};
    s.transakce.forEach(function (t) { if (t.imp) zname[t.imp] = true; if (t.imp2) zname[t.imp2] = true; });
    // a co jste možná zapsali ručně nebo z e-mailu: stejná částka ±3 dny na stejném účtu
    var pouzite = {};
    r.pohyby.forEach(function (p) {
      p.uz = !!zname[p.otisk];
      p.vybrano = !p.uz;
      p.mozna = null;
      if (p.uz) return;
      var t = s.transakce.filter(function (x) {
        return !pouzite[x.id] && jeStejnaPlatba(x, p, imp.ucet, null, function (q) { return !q.imp || zPosty(q); });
      })[0];
      if (t) { pouzite[t.id] = true; p.mozna = t; p.vybrano = false; }
    });
    r.pohyby.sort(function (a, b) { return a.datum < b.datum ? 1 : (a.datum > b.datum ? -1 : 0); });
    imp.pohyby = r.pohyby;
    vykresliImportSeznam();
  }

  function potrebujePomoc(p) {
    return !p.prevod && !p.presun && !p.zdrojKat && !p.rucne;
  }

  function radekImportu(p, i) {
    var zn = p.typ === 'prijem' ? 'prijem' : 'vydaj';
    var katHtml;
    if (p.presun) {
      katHtml = ik('ui-prevod') + '<span>' + (p.typ === 'prijem' ? 'Přesun z: ' : 'Přesun → ') + esc(D.ucet(p.presun).nazev) + '</span>';
    } else if (p.prevod) {
      var h = uctyHotovosti();
      katHtml = ik('ui-prevod') + '<span>Výběr → ' + esc(h ? h.nazev : 'hotovost') + '</span>';
    } else {
      var k = D.kategorie(p.kat);
      katHtml = ik(k.ikona) + '<span>' + esc(p.kat ? k.nazev : 'Vybrat kategorii') + '</span>';
    }
    var barva = p.prevod || p.presun ? 'var(--ink-3)' : G.barva(D.kategorie(p.kat).barva);
    var pod = D.popisDne(p.datum).split(' · ')[0];
    if (p.mozna) pod += (zPosty(p.mozna) ? ' · už zapsáno z e-mailu' : ' · už zapsáno ručně') + (p.mozna.pozn ? ' („' + esc(p.mozna.pozn) + '“)' : '') + '?';
    return '<div class="imp-radek' + (p.vybrano ? '' : ' vypnuto') + '">' +
      '<button class="imp-check" data-impprepni="' + i + '" aria-label="Zapsat tento pohyb">' +
        (p.vybrano ? ik('ui-ok') : '') + '</button>' +
      '<span class="imp-text"><span class="imp-popis">' + esc(p.popis) + '</span>' +
        '<span class="imp-pod">' + pod + '</span></span>' +
      '<span class="imp-castka ' + zn + '">' + (p.typ === 'prijem' ? '+' : '−') + esc(cislo(p.suma)) + '</span>' +
      '<button class="imp-kat' + (potrebujePomoc(p) ? ' imp-kat-chybi' : '') + '" data-impkat="' + i +
        '" style="--kat-barva:' + barva + '">' + katHtml + ik('ui-dolu') + '</button>' +
    '</div>';
  }

  function vykresliImportSeznam() {
    var r = imp.rozbor;
    var pohyby = imp.pohyby;
    var nove = pohyby.filter(function (p) { return !p.uz; });
    var uzPocet = pohyby.length - nove.length;
    var u = D.ucet(imp.ucet);

    var html = '<div class="karta imp-souhrn">' +
      '<div class="imp-soubor">' + ik('dokument') + '<b>' + esc(imp.nazev || 'výpis') + '</b></div>';
    if (pohyby.length) {
      var od = pohyby[pohyby.length - 1].datum, doKdy = pohyby[0].datum;
      html += '<div>' + pohyby.length + ' ' + tvarPohybu(pohyby.length) + ' · ' +
        esc(D.popisDne(od).split(' · ')[0]) + ' – ' + esc(D.popisDne(doKdy).split(' · ')[0]) +
        '</div>';
      var ucty = D.bezneUcty().filter(function (x) { return x.ikona !== 'hotovost'; });
      html += '<div class="imp-ucet"><span>Do účtu' + (imp.ucetSam ? ' <i>(poznáno podle souboru)</i>' : '') +
        '</span><div class="chipy chipy-obal">' + ucty.map(function (x) {
          return '<button class="chip' + (x.id === imp.ucet ? ' chip-akt' : '') + '" data-impucetseznam="' +
            esc(x.id) + '">' + ik(x.ikona) + esc(x.nazev) + '</button>';
        }).join('') + '</div></div>';
      if (uzPocet) html += '<div class="imp-uz">' + uzPocet + ' ' + tvarPohybu(uzPocet) +
        ' už v appce je, ty se znovu nezapíšou.</div>';
    }
    if (r.chyba) html += '<div class="imp-chyba">' + esc(r.chyba) + '</div>';
    html += '</div>';

    // ruční přiřazení sloupců, kdyby odhad nesedl
    if (r.format !== 'GPC' && r.hlavicka && r.hlavicka.length) {
      var volby = function (vybrany, prazdna) {
        return (prazdna ? '<option value="">— nic —</option>' : '') + r.hlavicka.map(function (h, i) {
          return '<option value="' + i + '"' + (i === vybrany ? ' selected' : '') + '>' +
            esc(h || ('Sloupec ' + (i + 1))) + '</option>';
        }).join('');
      };
      var sl = r.sloupce || {};
      html += '<details class="podrobnosti imp-sloupce"' + (r.chyba ? ' open' : '') + '>' +
        '<summary><span>Sloupce ze souboru</span><span class="podrobnosti-souhrn">kdyby něco nesedělo</span></summary>' +
        '<label class="radek-pole"><span>Datum</span><select class="pole" data-impsloupec="datum">' + volby(sl.datum, false) + '</select></label>' +
        '<label class="radek-pole"><span>Částka</span><select class="pole" data-impsloupec="castka">' + volby(sl.castka, false) + '</select></label>' +
        '<label class="radek-pole"><span>Kdo / co</span><select class="pole" data-impsloupec="nazev">' + volby(sl.nazev, true) + '</select></label>' +
        '<label class="radek-pole"><span>Zpráva</span><select class="pole" data-impsloupec="zprava">' + volby(sl.zprava, true) + '</select></label>' +
      '</details>';
    }

    var pomoc = [], hotove = [], mozna = [];
    pohyby.forEach(function (p, i) {
      if (p.uz) return;
      if (p.mozna) mozna.push(radekImportu(p, i));
      else if (potrebujePomoc(p)) pomoc.push(radekImportu(p, i));
      else hotove.push(radekImportu(p, i));
    });
    if (pomoc.length) {
      html += '<div class="den-nadpis"><span>Nevím, kam patří (' + pomoc.length + ')</span></div>' +
        '<p class="napoveda imp-rada">Klepněte na kategorii. Stejný obchod se zařadí i jinde a příště už to appka bude vědět.</p>' +
        '<div class="skupina-karta">' + pomoc.join('') + '</div>';
    }
    if (hotove.length) {
      html += '<div class="den-nadpis"><span>Roztříděno samo (' + hotove.length + ')</span></div>' +
        '<div class="skupina-karta">' + hotove.join('') + '</div>';
    }
    if (mozna.length) {
      html += '<div class="den-nadpis"><span>Možná už zapsané (' + mozna.length + ')</span></div>' +
        '<p class="napoveda imp-rada">Tyhle se nezapíšou, dokud je nezaškrtnete.</p>' +
        '<div class="skupina-karta">' + mozna.join('') + '</div>';
    }
    if (!nove.length && pohyby.length) {
      html += '<p class="prazdno">Všechno z tohohle výpisu už v appce je.</p>';
    }
    html += '<button class="tl tl-siroke" id="import-jiny">Vybrat jiný soubor</button>' +
      '<button class="tl tl-siroke tl-radek imp-ukazka-tl" id="import-ukazka">' + ik('ui-zamek') +
        ' Něco nesedí? Anonymní ukázka pro opravu</button>';

    $('import-telo').innerHTML = html;
    obnovPatuImportu();
  }

  function obnovPatuImportu() {
    var n = imp.pohyby.filter(function (p) { return p.vybrano && !p.uz; }).length;
    $('import-pata').hidden = !imp.pohyby.length;
    $('import-zapsat').disabled = n === 0;
    $('import-zapsat').textContent = n ? 'Zapsat ' + n + ' ' + tvarPohybu(n) : 'Není co zapsat';
  }

  function vyberKategoriiImportu(i) {
    var p = imp.pohyby[i];
    if (!p) return;
    vyberImport = i;
    var hotovost = p.typ === 'vydaj' ? uctyHotovosti() : null;
    dialog({
      titulek: 'Kam to patří?',
      telo: '<p><b>' + esc(p.popis) + '</b> · ' + esc(cislo(p.suma)) + ' ' + esc(mena()) + '</p>' +
        '<div class="kat-mrizka">' + D.kategoriePodlePouziti(p.typ).map(function (k) {
          return '<button class="kat-tl' + (!p.prevod && !p.presun && k.id === p.kat ? ' vybrano' : '') +
            '" data-impvyber="' + esc(k.id) + '" style="--kat-barva:' + G.barva(k.barva) + '">' +
            ik(k.ikona) + '<span>' + esc(k.nazev) + '</span></button>';
        }).join('') + '</div>' +
        (hotovost ? '<button class="tl tl-siroke tl-radek" style="margin-top:0" data-impvyber="__prevod">' +
          ik('ui-prevod') + ' Výběr hotovosti → ' + esc(hotovost.nazev) + '</button>' : '') +
        jineUcty(imp.ucet).map(function (u) {
          return '<button class="tl tl-siroke tl-radek" data-impvyber="__ucet:' + esc(u.id) + '">' + ik('ui-prevod') +
            (p.typ === 'prijem' ? ' Přesun z mého účtu: ' : ' Přesun na můj účet: ') + esc(u.nazev) + '</button>';
        }).join(''),
      ano: 'Zavřít', bezZruseni: true
    });
  }

  function nastavKategoriiImportu(i, kat) {
    var p = imp.pohyby[i];
    var prevod = kat === '__prevod';
    var presun = kat.indexOf('__ucet:') === 0 ? kat.slice(7) : null;
    function prirad(x) {
      x.prevod = prevod;
      x.presun = presun;
      x.kat = prevod || presun ? null : kat;
      x.rucne = true;
      if (!x.uz && !x.mozna) x.vybrano = true;
    }
    prirad(p);
    var dalsi = 0;
    // přesun mezi účty platí jen pro tuhle platbu, stejné jméno může mít i jiná; vklad do investice se pamatuje
    var jeInv = zapamatujInvestici(p.klic, presun);
    if (p.klic && (!presun || jeInv)) {
      if (!prevod && !presun) imp.nauceno[p.klic] = kat;
      imp.pohyby.forEach(function (x) {
        if (x === p || x.rucne || x.klic !== p.klic || x.typ !== p.typ) return;
        prirad(x);
        dalsi++;
      });
    }
    zavriDialog();
    vykresliImportSeznam();
    if (dalsi) hlaska('Zařazeno i u ' + dalsi + ' dalších ' + (dalsi === 1 ? 'platby' : 'plateb') + ' stejného obchodu.');
  }

  function zapisImport() {
    var s = D.stav();
    var hotovost = uctyHotovosti();
    var vybrane = imp.pohyby.filter(function (p) { return p.vybrano && !p.uz; });
    if (!vybrane.length) return;
    vybrane.forEach(function (p) {
      var prevod = p.prevod && hotovost;
      D.pridejTransakci(Object.assign({
        datum: p.datum, castka: p.suma,
        typ: prevod ? 'prevod' : p.typ,
        kat: prevod ? null : p.kat,
        ucet: imp.ucet,
        ucetDo: prevod ? hotovost.id : null,
        pozn: p.popis,
        imp: p.otisk,
        klic: p.klic || null
      }, p.presun && p.presun !== imp.ucet ? poliPresunu(p, imp.ucet, p.presun) : {}));
    });
    Object.keys(imp.nauceno).forEach(function (k) { s.pravidla[k] = imp.nauceno[k]; });
    s.nastaveni.posledniImport = D.dnesISO();
    s.nastaveni.importUcet = imp.ucet;
    if (imp.podpis) {
      s.nastaveni.ucetPodleVypisu = s.nastaveni.ucetPodleVypisu || {};
      s.nastaveni.ucetPodleVypisu[imp.podpis] = imp.ucet;
    }
    D.ulozHned();

    var ucetId = imp.ucet;
    var n = vybrane.length;
    // ukázat měsíc, kam spadá nejnovější pohyb
    var nej = vybrane.reduce(function (a, p) { return p.datum > a ? p.datum : a; }, '');
    P.ukazMesic(+nej.slice(0, 4), +nej.slice(5, 7) - 1);
    zavriImport();
    jdi('prehled');

    var u = D.ucet(ucetId);
    var z = Math.round(D.zustatekUctu(ucetId) * 100) / 100;
    dialog({
      titulek: 'Zapsáno ' + n + ' ' + tvarPohybu(n),
      telo: '<p>Ještě zůstatek: podle appky je teď na účtu <b>' + esc(u.nazev) + '</b> ' +
        esc(kc(z)) + '. Když banka ukazuje jinou částku, přepište ji.</p>' +
        '<input class="pole" id="d-zustatek" inputmode="decimal" value="' + z + '">',
      ano: 'Uložit', ne: 'Sedí',
      potvrd: function () {
        var nova = parsujCastku($('d-zustatek').value);
        if (isNaN(nova)) { hlaska('Tohle není částka.'); return false; }
        if (Math.abs(nova - z) > 0.004) {
          var uc = D.najdi(D.stav().ucty, ucetId);
          if (uc) uc.pocatek = Math.round(((Number(uc.pocatek) || 0) + nova - z) * 100) / 100;
          D.ulozHned();
          hlaska('Zůstatek srovnán s bankou.');
        }
        return true;
      }
    });
  }

  function zapojImport() {
    naSlys($('import-zavrit'), 'click', zavriImport);
    naSlys($('import-zapsat'), 'click', zapisImport);
    naSlys($('pole-vypis'), 'change', function () {
      var soubor = this.files && this.files[0];
      this.value = '';
      if (soubor && imp) nactiSouborVypisu(soubor);
    });
    naSlys($('import-telo'), 'click', function (e) {
      if (!imp) return;
      var u = e.target.closest('[data-impucet]');
      if (u) { imp.ucet = u.getAttribute('data-impucet'); vykresliImportUvod(); return; }
      var us = e.target.closest('[data-impucetseznam]');
      if (us) { imp.ucet = us.getAttribute('data-impucetseznam'); imp.ucetSam = false; zpracujImport(); return; }
      var bk = e.target.closest('[data-impbanka]');
      if (bk) {
        imp.banka = bk.getAttribute('data-impbanka');
        D.stav().nastaveni.banka = imp.banka; D.uloz();
        vykresliImportUvod(); return;
      }
      if (e.target.closest('#import-ukazka')) { ukazkaVypisu(); return; }
      if (e.target.closest('#import-vybrat') || e.target.closest('#import-jiny')) {
        $('pole-vypis').click(); return;
      }
      var pr = e.target.closest('[data-impprepni]');
      if (pr) {
        var p = imp.pohyby[Number(pr.getAttribute('data-impprepni'))];
        if (p) { p.vybrano = !p.vybrano; vykresliImportSeznam(); }
        return;
      }
      var k = e.target.closest('[data-impkat]');
      if (k) vyberKategoriiImportu(Number(k.getAttribute('data-impkat')));
    });
    naSlys($('import-telo'), 'change', function (e) {
      var sel = e.target.closest('[data-impsloupec]');
      if (!sel || !imp) return;
      imp.vynucene = {};
      vse('[data-impsloupec]', $('import-telo')).forEach(function (x) {
        imp.vynucene[x.getAttribute('data-impsloupec')] = x.value;
      });
      zpracujImport();
    });
    naSlys($('dialog-telo'), 'click', function (e) {
      if (vyberImport === null || !imp) return;
      var b = e.target.closest('[data-impvyber]');
      if (b) nastavKategoriiImportu(vyberImport, b.getAttribute('data-impvyber'));
    });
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
      p.klic = global.FImport.klic({ nazev: p.popis });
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

  function D_bez(t) { return global.FImport.bezDiakritiky(t); }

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
    s.nastaveni.posledniPosta = s.nastaveni.posledniImport = D.dnesISO();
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

  /** Výpis poslaný přes „Sdílet“ – servisní vrstva ho odložila do mezipaměti. */
  function nactiSdilenyVypis() {
    if (!global.caches) { otevriImport(); return; }
    var klic = './sdileny-vypis';
    caches.open('moje-finance-sdileni').then(function (c) {
      return c.match(klic).then(function (odp) {
        if (!odp) { otevriImport(); return; }
        var nazev = decodeURIComponent(odp.headers.get('x-nazev') || 'vypis.csv');
        return odp.blob().then(function (blob) {
          c.delete(klic);
          otevriImport();
          var soubor;
          try { soubor = new File([blob], nazev); } catch (e) { soubor = blob; soubor.name = nazev; }
          nactiSouborVypisu(soubor);
        });
      });
    }).catch(function () { otevriImport(); });
  }

  return {
    zapoj: function () { zapojImport(); zapojPostu(); },
    vykresliPresuny: vykresliPresuny, vyresPresuny: vyresPresuny,
    otevriImport: otevriImport, zavriImport: zavriImport, zavriPostu: zavriPostu,
    vezmiDavkuZAdresy: vezmiDavkuZAdresy, nactiSdilenyVypis: nactiSdilenyVypis,
    zapomenVyber: function () { vyberImport = null; }
  };
  };
})(window);
