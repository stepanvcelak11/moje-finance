/* ---------------------------------------------------------------
   plany.js – obrazovky Plány a Investice (přepínač na stránce Účty)
   Výpočty jsou v data.js, tady je jen zobrazení a dialogy.
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  var P = null;                 // pomocníci z app.js (dialog, hlaska, kc…)
  var rezim = 'ucty';
  var vyhled = null;            // { start, mesicne, vynos, roku }
  function D() { return global.FData; }
  function G() { return global.FGrafy; }
  function kc(c) { return P.esc(P.kc(Math.round(c))); }

  /** Zaokrouhlí nahoru na hezkou částku, ať se lépe pamatuje. */
  function hezky(c) { var k = c > 20000 ? 1000 : 100; return Math.ceil(c / k - 1e-9) * k; }

  function barvyVolby(vybrana) {
    return '<label>Barva</label><select class="pole" id="d-barva">' +
      ['modrá', 'oranžová', 'zelená', 'žlutá', 'růžová', 'tmavě zelená', 'fialová', 'červená'].map(function (n, i) {
        return '<option value="' + (i + 1) + '"' + (i + 1 === vybrana ? ' selected' : '') + '>' + n + '</option>';
      }).join('') + '</select>';
  }

  function tvarMesicu(n) { return n + ' ' + (n === 1 ? 'měsíc' : (n < 5 ? 'měsíce' : 'měsíců')); }

  /* ---------- plány ---------- */

  function termin(t) { return D().MESICE[+t.slice(5, 7) - 1].toLowerCase() + ' ' + t.slice(0, 4); }

  function radekPlanu(c) {
    var s = D().stavCile(c), pod;
    if (s.hotovo) pod = '<b>Splněno.</b>';
    else if (s.poTerminu) pod = 'Termín už byl (' + P.esc(termin(c.termin)) + '), chybí <b>' + kc(s.zbyva) + '</b>.';
    else if (s.mesicne) pod = 'Odkládejte <b>' + kc(hezky(s.mesicne)) + ' měsíčně</b> a v ' + tvarMesicuV(c.termin) + ' to máte.';
    else pod = 'Chybí <b>' + kc(s.zbyva) + '</b>. Doplňte termín a spočítám, kolik odkládat.';
    return '<button class="plan" data-plan="' + P.esc(c.id) + '">' +
      '<span class="plan-hlava"><span>' + P.esc(c.nazev) + '</span><span>' + Math.floor(s.podil * 100) + ' %</span></span>' +
      '<span class="plan-pruh"><span style="width:' + (s.podil * 100).toFixed(1) + '%;background:' + G().barva(c.barva) + '"></span></span>' +
      '<span class="plan-pod">' + kc(s.mam) + ' z ' + kc(c.cil) + (s.ucet ? ' · podle účtu ' + P.esc(s.ucet.nazev) : '') +
      '<br>' + pod + '</span></button>';
  }

  var V_MESICI = ['lednu', 'únoru', 'březnu', 'dubnu', 'květnu', 'červnu', 'červenci', 'srpnu', 'září', 'říjnu', 'listopadu', 'prosinci'];
  function tvarMesicuV(t) { return V_MESICI[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4); }

  function vykresliPlany() {
    var cile = D().stav().cile, html = '';
    if (cile.length) {
      var potreba = 0, sUctem = {};
      cile.forEach(function (c) {
        var s = D().stavCile(c);
        potreba += s.mesicne || 0;
        if (s.ucet) sUctem[s.ucet.id] = true;
      });
      var m = D().obvyklyMesic(sUctem), volne = m.prijmy - m.vydaje - m.investice;
      html += '<div class="cisla cisla-dve"><div class="cislo-dl"><span>Na plány měsíčně</span><b>' + kc(potreba) + '</b><i>podle termínů</i></div>' +
        '<div class="cislo-dl"><span>Obvykle vám zbude</span><b>' + (m.mesicu ? kc(volne) : '–') + '</b><i>' +
        (m.mesicu ? 'průměr za ' + tvarMesicu(m.mesicu) + (m.investice > 0 ? ', po investicích' : '') : 'po prvním celém měsíci') + '</i></div></div>';
      if (m.mesicu && potreba > 0) {
        html += '<p class="graf-pod" style="margin:0 4px">' + (volne >= potreba
          ? volne - potreba < 1 ? 'Vychází to přesně, bez rezervy.' : 'Vychází to, ještě vám zůstane <b>' + kc(volne - potreba) + '</b> měsíčně.'
          : 'Chybí <b>' + kc(potreba - volne) + '</b> měsíčně. Pomůže posunout termín, nebo ubrat v některé kategorii.') + '</p>';
      }
      html += '<div class="karta">' + cile.map(radekPlanu).join('') + '</div>';
    } else {
      html += '<div class="karta"><div class="karta-hlava"><h2>Na co si chcete našetřit?</h2></div>' +
        '<p class="napoveda napoveda-nahore">Napište částku a termín. Spočítám, kolik měsíčně odkládat a jestli na to vychází.</p></div>';
    }
    html += '<div class="tlacitka-radek">' +
      (cile.some(function (c) { return c.druh === 'rezerva'; }) ? '' : '<button class="tl" data-novy-plan="rezerva">+ Železná rezerva</button>') +
      '<button class="tl" data-novy-plan="dovolena">+ Dovolená</button>' +
      '<button class="tl tl-hlavni" data-novy-plan="">+ Vlastní plán</button></div>' + global.FPrehledy.dluhyHtml();
    P.$('majetek-plany').innerHTML = html;
  }

  function dialogPlanu(id, druh) {
    var s = D().stav(), c = id ? D().najdi(s.cile, id) : null, m = D().obvyklyMesic();
    var navrh = { rezerva: { nazev: 'Železná rezerva', cil: m.mesicu ? hezky(m.vydaje * 3) : '' }, dovolena: { nazev: 'Dovolená', cil: '' } }[druh] || { nazev: '', cil: '' };
    // jeden účet může patřit jen k jednomu plánu, jinak by se peníze počítaly dvakrát
    var ucty = s.ucty.filter(function (u) {
      return !s.cile.some(function (x) { return x !== c && x.ucet === u.id; });
    });
    P.dialog({
      titulek: c ? 'Upravit plán' : 'Nový plán', zamer: !c, ano: 'Uložit',
      telo: '<label>Název</label><input class="pole" id="d-nazev" maxlength="40" value="' + P.esc(c ? c.nazev : navrh.nazev) + '" placeholder="např. Nové auto">' +
        '<label>Kolik potřebujete (' + P.esc(P.mena()) + ')</label><input class="pole" id="d-cil" inputmode="decimal" value="' + (c ? c.cil : navrh.cil) + '">' +
        (druh === 'rezerva' && m.mesicu ? '<p class="napoveda" style="margin:-4px 0 8px;padding:0">Tři vaše obvyklé měsíce výdajů.</p>' : '') +
        '<label>Do kdy (nemusí být)</label><input class="pole" id="d-termin" type="month" value="' + P.esc((c && c.termin) || '') + '">' +
        '<label>Kde peníze jsou</label><select class="pole" id="d-ucet"><option value="">Zapíšu ručně</option>' + ucty.map(function (u) {
          return '<option value="' + P.esc(u.id) + '"' + (c && c.ucet === u.id ? ' selected' : '') + '>Celý účet ' + P.esc(u.nazev) + '</option>';
        }).join('') + '</select>' +
        '<div id="d-mam-obal"><label>Už mám našetřeno (' + P.esc(P.mena()) + ')</label><input class="pole" id="d-mam" inputmode="decimal" value="' + (c ? c.mam || 0 : 0) + '"></div>' +
        barvyVolby(c ? c.barva : s.cile.length % 8 + 1) +
        (c ? '<button class="tl tl-nebezpeci tl-siroke" id="d-smaz">Smazat plán</button>' : ''),
      potvrd: function () {
        var nazev = P.$('d-nazev').value.trim(), cil = P.castka(P.$('d-cil').value), mam = P.castka(P.$('d-mam').value || '0');
        var t = P.$('d-termin').value.trim();
        if (!nazev) { P.hlaska('Napište název plánu.'); return false; }
        if (!(cil > 0)) { P.hlaska('Napište, kolik potřebujete.'); return false; }
        if (isNaN(mam) || mam < 0) { P.hlaska('Našetřená částka není číslo.'); return false; }
        if (t && !/^\d{4}-(0[1-9]|1[0-2])$/.test(t)) { P.hlaska('Termín napište jako rok-měsíc, třeba 2027-06.'); return false; }
        var cilovy = c || { id: D().noveId('c'), druh: druh || '' };
        cilovy.nazev = nazev; cilovy.cil = cil; cilovy.mam = mam; cilovy.termin = t || null;
        cilovy.ucet = P.$('d-ucet').value || null; cilovy.barva = Number(P.$('d-barva').value);
        if (!c) s.cile.push(cilovy);
        D().ulozHned(); P.hlaska('Uloženo.');
        return true;
      }
    });
    function schovej() { P.$('d-mam-obal').hidden = !!P.$('d-ucet').value; }
    P.naSlys(P.$('d-ucet'), 'change', schovej); schovej();
    if (c) P.naSlys(P.$('d-smaz'), 'click', function () {
      var i = s.cile.indexOf(c);
      s.cile.splice(i, 1); D().ulozHned(); P.zavriDialog(); P.vykresli();
      P.hlaska('Plán smazán.', { popis: 'Zpět', fn: function () { D().stav().cile.splice(i, 0, c); D().ulozHned(); P.vykresli(); } });
    });
  }

  /** Na Přehledu jen první tři nesplněné. */
  function vykresliKartu() {
    var cile = D().stav().cile.filter(function (c) { return !D().stavCile(c).hotovo; }).slice(0, 3);
    P.$('karta-plany').hidden = !cile.length;
    P.$('plany-prehled').innerHTML = cile.map(radekPlanu).join('');
  }

  /* ---------- investice ---------- */

  function zisk(z, vlozeno) {
    var r = Math.round(z);
    return '<span class="inv-zisk ' + (r > 0 ? 'plus' : (r < 0 ? 'minus' : '')) + '">' + (r > 0 ? '+' : (r < 0 ? '−' : '')) + kc(Math.abs(r)) +
      (vlozeno > 0 ? ' (' + (z / vlozeno * 100).toFixed(1).replace('.', ',').replace('-', '−') + ' %)' : '') + '</span>';
  }

  function stariHodnoty(p) {
    if (!p.posledni) return 'zatím jen z pohybů na účtu';
    var dni = Math.round((D().zISO(D().dnesISO()) - D().zISO(p.posledni.d)) / 86400000);
    return dni === 0 ? 'částka zadaná dnes' : 'částka zadaná před ' + dni + ' ' + (dni === 1 ? 'dnem' : 'dny');
  }

  function vykresliInvestice() {
    var s = D().souhrnInvestic(), html = '';
    if (!s.polozky.length) {
      html = '<div class="karta"><div class="karta-hlava"><h2>Přidejte svoje investice</h2></div>' +
        '<p class="napoveda napoveda-nahore">Napište, kde zhruba kolik máte. Když pak z účtu něco pošlete brokerovi nebo od něj přijde zpátky, částka se sama upraví. ' +
        'Růst a pokles cen appka nezná, číslo je tedy přibližné.</p>' +
        '<button class="tl tl-hlavni tl-siroke" data-nova-investice>+ Přidat investici</button></div>';
    } else {
      var odhad = s.polozky.some(function (p) { return p.jenOdhad; });
      html = '<div class="cisla' + (s.seZiskem ? '' : ' cisla-dve') + '"><div class="cislo-dl"><span>Máte tam cca</span><b>' + kc(s.hodnota) +
        '</b><i>' + (odhad ? 'podle vkladů a výběrů' : '') + '</i></div>' +
        '<div class="cislo-dl"><span>Letos přidáno</span><b>' + (s.pridano < -0.5 ? '−' : '') + kc(Math.abs(s.pridano)) + '</b><i>z pohybů na účtech</i></div>' +
        (s.seZiskem ? '<div class="cislo-dl"><span>' + (s.zisk < 0 ? 'Ztráta' : 'Zisk') + '</span><b>' + kc(Math.abs(s.zisk)) + '</b><i>' +
          (s.vlozeno > 0 ? (s.zisk / s.vlozeno * 100).toFixed(1).replace('.', ',').replace('-', '−') + ' % z vloženého' : '') + '</i></div>' : '') + '</div>' +
        '<div class="karta">' + (s.polozky.length > 1 ? G().pruhPodilu(s.polozky.filter(function (p) { return p.hodnota > 0; }).map(function (p) {
          return { nazev: p.nazev, castka: p.hodnota, barva: p.barva };
        }), P.kc) : '') + s.polozky.map(function (p) {
          return '<button class="plan" data-investice="' + P.esc(p.id) + '"><span class="plan-hlava"><span><i class="tecka" style="background:' +
            G().barva(p.barva) + '"></i> ' + P.esc(p.nazev) + '</span><span>' + kc(p.hodnota) + (p.jenOdhad ? '' : zisk(p.zisk, p.vlozeno)) + '</span></span>' +
            '<span class="plan-pod">' + [p.jenOdhad ? '' : 'vloženo ' + kc(p.vlozeno), s.hodnota > 0 ? Math.round(p.hodnota / s.hodnota * 100) + ' % celku' : '',
              p.pridano ? 'letos ' + (p.pridano > 0 ? '+' : '−') + kc(Math.abs(p.pridano)) : ''].filter(Boolean).join(' · ') +
            '<br>' + stariHodnoty(p) + '</span></button>';
        }).join('') + '</div>' +
        '<div class="tlacitka-radek"><button class="tl tl-hlavni" id="tl-hodnoty">Opravit částky</button>' +
        '<button class="tl" data-vklad>↔ Vložit peníze</button><button class="tl" data-nova-investice>+ Přidat investici</button></div>';
      var v = D().vyvojInvestic(12);
      html += '<div class="karta"><div class="karta-hlava"><h2>Vývoj</h2></div>' + (v.length > 1
        ? G().caraInvestic(v, [v[0].popis, v[v.length - 1].popis], P.kc, odhad)
        : '<p class="graf-pod">Graf se ukáže příští měsíc. Když se cena hodně pohne, můžete částku kdykoli opravit.</p>') + '</div>';
    }
    html += '<div class="karta"><div class="karta-hlava"><h2>Co z toho může být</h2></div><div class="vyhled-pole">' +
      [['start', 'Na začátku'], ['mesicne', 'Měsíčně přidám'], ['vynos', 'Výnos % za rok'], ['roku', 'Kolik let']].map(function (x) {
        return '<label>' + x[1] + '<input class="pole" inputmode="decimal" data-vyhled="' + x[0] + '" value="' + P.esc(String(zaklad(s)[x[0]]).replace('.', ',')) + '"></label>';
      }).join('') + '</div><div id="vyhled"></div></div>';
    P.$('majetek-investice').innerHTML = html;
    vykresliVyhled();
  }

  function zaklad(s) {
    if (!vyhled) {
      var m = D().obvyklyMesic().investice;
      vyhled = { start: null, mesicne: m > 0 ? hezky(m) : 1000, vynos: 5, roku: 20 };
    }
    return Object.assign({}, vyhled, { start: vyhled.start === null ? Math.max(0, Math.round(s.hodnota)) : vyhled.start });
  }

  function vykresliVyhled() {
    var z = zaklad(D().souhrnInvestic()), el = P.$('vyhled');
    var ok = z.start >= 0 && z.mesicne >= 0 && z.vynos > -50 && z.vynos <= 50 && z.roku >= 1 && z.roku <= 60;
    if (!ok) { el.innerHTML = '<p class="graf-pod">Zadejte 1 až 60 let a výnos nejvýš 50 %.</p>'; return; }
    var roku = Math.round(z.roku), body = D().narust(z.start, z.mesicne, z.vynos, roku), k = body[body.length - 1];
    el.innerHTML = '<p class="vyhled-vysledek">Za ' + roku + ' ' + (roku === 1 ? 'rok' : (roku < 5 ? 'roky' : 'let')) + ' zhruba<b>' + kc(k.hodnota) + '</b>' +
      'z toho vložíte ' + kc(k.vlozeno) + '. Při inflaci 2 % to má kupní sílu dnešních ' + kc(k.hodnota / Math.pow(1.02, roku)) + '.</p>' +
      G().caraInvestic(body, ['dnes', 'za ' + roku + ' ' + (roku === 1 ? 'rok' : (roku < 5 ? 'roky' : 'let'))], P.kc) +
      '<p class="graf-pod">Je to jen výpočet, ne předpověď. Skutečný výnos kolísá a může být i záporný.</p>';
  }

  function dialogInvestice(id) {
    var s = D().stav(), u = id ? D().najdi(s.ucty, id) : null;
    var vl = u && !u.jenOdhad ? Math.round(D().vlozeno(u) * 100) / 100 : '', ho = u ? Math.round(D().zustatekUctu(u.id) * 100) / 100 : '';
    P.dialog({
      titulek: u ? 'Upravit investici' : 'Nová investice', zamer: !u, ano: 'Uložit',
      telo: '<label>Název</label><input class="pole" id="d-nazev" maxlength="30" value="' + P.esc(u ? u.nazev : '') + '" placeholder="např. Portu, ETF, stavebko">' +
        '<label>Kolik tam teď zhruba máte (' + P.esc(P.mena()) + ')</label><input class="pole" id="d-hodnota" inputmode="decimal" value="' + ho + '">' +
        '<details class="podrobnosti"' + (vl === '' ? '' : ' open') + '><summary><span>Chci vidět i zisk</span><span class="podrobnosti-souhrn">nemusí být</span></summary>' +
        '<label>Kolik jste dosud vložili (' + P.esc(P.mena()) + ')</label><input class="pole" id="d-vlozeno" inputmode="decimal" value="' + vl + '"></details>' +
        barvyVolby(u ? u.barva : D().investice().length % 8 + 1) +
        (u ? '<button class="tl tl-siroke" id="d-vklad">↔ Vložit peníze</button><button class="tl tl-nebezpeci tl-siroke" id="d-smaz">Smazat investici</button>' : ''),
      potvrd: function () {
        var nazev = P.$('d-nazev').value.trim(), v = P.castka(P.$('d-vlozeno').value), h = P.castka(P.$('d-hodnota').value);
        if (!nazev) { P.hlaska('Napište název investice.'); return false; }
        if (isNaN(h)) { P.hlaska('Napište, kolik tam zhruba máte.'); return false; }
        var odhad = !P.$('d-vlozeno').value.trim();
        if (!odhad && isNaN(v)) { P.hlaska('Vložená částka není číslo.'); return false; }
        if (odhad) v = u ? D().vlozeno(u) : h;
        if (u) {
          u.jenOdhad = odhad; u.nazev = nazev; u.barva = Number(P.$('d-barva').value);
          u.pocatek = Math.round(((Number(u.pocatek) || 0) + v - D().vlozeno(u)) * 100) / 100;
          if (Math.abs(h - ho) > 0.004) D().zapisHodnotu(u, h);
        } else {
          u = { id: D().noveId('u'), nazev: nazev, ikona: 'ui-grafy', barva: Number(P.$('d-barva').value),
            investice: true, jenOdhad: odhad, pocatek: v, od: D().dnesISO(), odCas: Date.now(), hodnoty: [] };
          s.ucty.push(u); D().zapisHodnotu(u, h);
        }
        D().ulozHned(); P.hlaska('Uloženo.');
        return true;
      }
    });
    if (!u) return;
    P.naSlys(P.$('d-vklad'), 'click', function () { P.zavriDialog(); P.prevodDo(u.id); });
    P.naSlys(P.$('d-smaz'), 'click', function () {
      P.zavriDialog();
      P.dialog({
        titulek: 'Smazat investici?', ano: 'Smazat', nebezpeci: true,
        telo: '<p><b>' + P.esc(u.nazev) + '</b> zmizí i s historií hodnot. Zapsané vklady zůstanou v Historii. Když jste ji prodali, ' +
          'zapište radši převod zpátky na účet.</p>',
        potvrd: function () {
          s.ucty.splice(s.ucty.indexOf(u), 1);
          s.cile.forEach(function (c) { if (c.ucet === u.id) c.ucet = null; });
          D().ulozHned(); P.hlaska('Smazáno.'); return true;
        }
      });
    });
  }

  /** Všechny hodnoty naráz – jednou za měsíc opsat z appky brokera. */
  function dialogHodnot() {
    var p = D().souhrnInvestic().polozky;
    P.dialog({
      titulek: 'Kolik tam teď máte?', zamer: true, ano: 'Uložit',
      telo: p.map(function (x, i) {
        return '<label>' + P.esc(x.nazev) + '</label><input class="pole" inputmode="decimal" id="d-h' + i + '" value="' + Math.round(x.hodnota * 100) / 100 + '">';
      }).join(''),
      potvrd: function () {
        var h = p.map(function (x, i) { return P.castka(P.$('d-h' + i).value); });
        if (h.some(isNaN)) { P.hlaska('Některá hodnota není číslo.'); return false; }
        p.forEach(function (x, i) { D().zapisHodnotu(D().najdi(D().stav().ucty, x.id), h[i]); });
        D().ulozHned(); P.hlaska('Uloženo.');
        return true;
      }
    });
  }

  /* ---------- přepínání a klepnutí ---------- */

  function vykresli() {
    P.vse('#prepinac-majetku button').forEach(function (b) {
      b.classList.toggle('prep-akt', b.getAttribute('data-majetek') === rezim);
    });
    ['ucty', 'plany', 'investice'].forEach(function (r) { P.$('majetek-' + r).hidden = r !== rezim; });
    if (rezim === 'plany') vykresliPlany();
    if (rezim === 'investice') vykresliInvestice();
  }

  function zapoj(pomocnici) {
    P = pomocnici;
    P.naSlys(P.$('prepinac-majetku'), 'click', function (e) {
      var b = e.target.closest('[data-majetek]');
      if (b) { rezim = b.getAttribute('data-majetek'); P.vykresli(); }
    });
    P.naSlys(P.$('majetek-plany'), 'click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-plan')) dialogPlanu(b.getAttribute('data-plan'));
      else if (b.hasAttribute('data-novy-plan')) dialogPlanu(null, b.getAttribute('data-novy-plan'));
    });
    P.naSlys(P.$('majetek-investice'), 'click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-investice')) dialogInvestice(b.getAttribute('data-investice'));
      else if (b.hasAttribute('data-nova-investice')) dialogInvestice(null);
      else if (b.hasAttribute('data-vklad')) P.prevodDo(D().souhrnInvestic().polozky[0].id);
      else if (b.id === 'tl-hodnoty') dialogHodnot();
    });
    P.naSlys(P.$('majetek-investice'), 'input', function (e) {
      var k = e.target.getAttribute('data-vyhled');
      if (!k) return;
      vyhled[k] = P.castka(e.target.value);
      vykresliVyhled();
    });
    function naPlany() { rezim = 'plany'; P.jdi('ucty'); }
    P.naSlys(P.$('tl-plany-vse'), 'click', naPlany);
    P.naSlys(P.$('plany-prehled'), 'click', naPlany);
  }

  global.FPlany = { zapoj: zapoj, vykresli: vykresli, vykresliKartu: vykresliKartu };
})(window);
