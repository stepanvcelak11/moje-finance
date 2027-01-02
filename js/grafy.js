/* ---------------------------------------------------------------
   grafy.js – jednoduché grafy z HTML prvků (žádná knihovna)

   Pravidla, kterých se drží:
   · barva patří KATEGORII, ne pořadí – po filtru si kategorie
     svou barvu podrží
   · dělený pruh nese nejvýš 6 dílů, zbytek se sečte do „Ostatní“
   · každé číslo je vypsané i slovy v seznamu pod grafem, barva
     tedy nikdy nenese význam sama
   --------------------------------------------------------------- */
(function (global) {
  'use strict';

  var MAX_DILU = 6;

  function barva(slot) {
    var n = Number(slot);
    if (!(n >= 1 && n <= 8)) n = 1;
    return 'var(--s' + n + ')';
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /** Nejvýš 6 dílů: pět největších + součet zbytku. */
  function slozDily(polozky) {
    if (polozky.length <= MAX_DILU) return polozky.slice();
    var hlavni = polozky.slice(0, MAX_DILU - 1);
    var zbytek = polozky.slice(MAX_DILU - 1);
    var soucet = zbytek.reduce(function (a, p) { return a + p.castka; }, 0);
    hlavni.push({
      kat: '__ostatni', nazev: 'Ostatní (' + zbytek.length + ')',
      ikona: 'stitek', barva: 0, castka: soucet,
      pocet: zbytek.reduce(function (a, p) { return a + p.pocet; }, 0),
      ostatni: true
    });
    return hlavni;
  }

  /** Vodorovný dělený pruh – část z celku na jeden pohled. */
  function pruhPodilu(polozky, formatuj) {
    var dily = slozDily(polozky);
    var celkem = dily.reduce(function (a, p) { return a + p.castka; }, 0);
    if (!celkem) return '';
    var html = '<div class="podil-pruh" role="img" aria-label="Rozdělení">';
    var predchoziSlot = null;
    dily.forEach(function (p) {
      var podil = p.castka / celkem * 100;
      var slot = p.ostatni ? 'ostatni' : String(p.barva);
      var vypln = p.ostatni ? 'var(--ink-3)' : barva(p.barva);
      // Kategorií je víc než odstínů, takže dva sousední díly mohou vyjít
      // stejně. Ten druhý dostane šrafu, aby se nesléval s prvním.
      var styl = 'width:' + podil.toFixed(2) + '%;background-color:' + vypln;
      if (slot === predchoziSlot) {
        styl += ';background-image:repeating-linear-gradient(45deg,' +
          'rgba(255,255,255,.38) 0 4px,rgba(255,255,255,0) 4px 9px)';
      }
      predchoziSlot = slot;
      html += '<div class="podil-dil" style="' + styl + '" title="' +
        esc(p.nazev + ' – ' + formatuj(p.castka) + ' (' + Math.round(podil) + ' %)') + '"></div>';
    });
    return html + '</div>';
  }

  var TREND_PRAH = 0.25;   // menší výkyv není zpráva, jen šum
  var TREND_RADKU = 5;     // a u drobných položek nikoho nezajímá

  /**
   * Odznak „proti obvyklému“: o kolik se kategorie liší od průměru
   * předchozích měsíců za stejně dlouhý úsek. Záměrně skoupý – kdyby
   * visel u každého řádku, přestane si ho člověk všímat.
   */
  function trendOdznak(t, poradi) {
    if (!t || poradi >= TREND_RADKU || Math.abs(t.podil) < TREND_PRAH) return '';
    var nahoru = t.podil > 0;
    var procent = Math.round(Math.abs(t.podil) * 100);
    var popis = (nahoru ? 'O ' + procent + ' % víc' : 'O ' + procent + ' % míň') +
      ' než průměr ' + t.mesicu + ' předchozích měsíců' +
      (t.cely ? '' : ' za prvních ' + t.dni + ' dní');
    return '<span class="kat-trend ' + (nahoru ? 'kat-trend-vys' : 'kat-trend-niz') +
      '" title="' + esc(popis) + '">' + (nahoru ? '↑' : '↓') + ' ' + procent + ' %</span>';
  }

  /** Žebříček kategorií: ikona, název, pruh, částka, podíl. */
  function seznamKategorii(polozky, formatuj, trendy) {
    var celkem = polozky.reduce(function (a, p) { return a + p.castka; }, 0);
    if (!celkem) return '';
    var max = polozky[0] ? polozky[0].castka : 1;
    return polozky.map(function (p, poradi) {
      var podil = p.castka / celkem * 100;
      var sirka = Math.max(2, p.castka / max * 100);
      return '<button class="kat-radek" data-kat="' + esc(p.kat) + '">' +
        '<span class="kat-ikona" style="color:' + (p.ostatni ? 'var(--ink-3)' : barva(p.barva)) +
          '">' + global.FIkony.svg(p.ikona) + '</span>' +
        '<span>' +
          '<span class="kat-jmeno">' + esc(p.nazev) +
            trendOdznak(trendy && trendy[p.kat], poradi) + '</span>' +
          '<span class="kat-pruh"><span class="kat-vypln" style="width:' + sirka.toFixed(1) +
            '%;background:' + barva(p.barva) + '"></span></span>' +
        '</span>' +
        '<span>' +
          '<span class="kat-castka">' + esc(formatuj(p.castka)) + '</span>' +
          '<span class="kat-procenta">' + podil.toFixed(podil < 10 ? 1 : 0) + ' %' +
            (p.pocet ? ' · ' + p.pocet + '×' : '') + '</span>' +
        '</span>' +
      '</button>';
    }).join('');
  }

  /**
   * Sloupce po měsících: příjmy vedle výdajů, společná osa.
   * Hodnoty se nevypisují u každého sloupce – čtou se klepnutím,
   * výchozí je poslední měsíc.
   */
  function grafMesicu(mesice, aktivni) {
    var max = 1;
    mesice.forEach(function (m) { max = Math.max(max, m.prijmy, m.vydaje); });
    var html = '<div class="mesice-obal"><div class="graf-cteni mesice-cteni"></div><div class="mesice-mrizka">';
    mesice.forEach(function (m, i) {
      var hp = Math.max(2, m.prijmy / max * 100);
      var hv = Math.max(2, m.vydaje / max * 100);
      html += '<button class="mesic-sloupec' + (i === aktivni ? ' akt' : '') + '" data-mesic="' + i + '">' +
        '<span class="mesic-dvojice">' +
          '<span class="mesic-bar mesic-bar-p" style="height:' + hp.toFixed(1) + '%"></span>' +
          '<span class="mesic-bar mesic-bar-v" style="height:' + hv.toFixed(1) + '%"></span>' +
        '</span>' +
        '<span class="mesic-popis">' + esc(m.popis) + '</span>' +
      '</button>';
    });
    html += '</div><div class="legenda">' +
      '<span><i class="tecka tecka-prijem"></i>Příjmy</span>' +
      '<span><i class="tecka tecka-vydaj"></i>Výdaje</span>' +
      '</div></div>';
    return html;
  }

  /**
   * Prstencový ukazatel: jeden poměr proti stropu (utraceno z příjmů).
   * Číslo uprostřed nese význam, barva ho jen podtrhuje.
   */
  function prstenec(podil, vypln, hlavni, pod) {
    var R = 42;
    var obvod = 2 * Math.PI * R;
    var kus = Math.max(0, Math.min(1, podil)) * obvod;
    return '<svg class="prstenec-svg" viewBox="0 0 100 100" role="img" aria-label="' +
        esc(hlavni + ' ' + pod) + '">' +
      '<circle class="prstenec-draha" cx="50" cy="50" r="' + R + '"></circle>' +
      '<circle class="prstenec-cara" cx="50" cy="50" r="' + R +
        '" style="stroke:' + vypln + ';stroke-dasharray:' + kus.toFixed(2) + ' ' +
        (obvod - kus).toFixed(2) + '"></circle>' +
    '</svg>' +
    '<span class="prstenec-stred"><b>' + esc(hlavni) + '</b><span>' + esc(pod) + '</span></span>';
  }

  /* =================================================================
     GRAFY NA SAMOSTATNÉ OBRAZOVCE
     ================================================================= */

  /** Sloupce po dnech měsíce; dnešek zvýrazněný, průměr jako čára. */
  function sloupceDnu(dny, dnesniDen, formatuj, klouzavy) {
    var max = 1, soucet = 0, dnu = 0;
    dny.forEach(function (d) {
      max = Math.max(max, d.vydaje);
      if (d.vydaje > 0) { soucet += d.vydaje; dnu++; }
    });
    var prumer = dnu ? soucet / dnu : 0;

    var html = '<div class="dny-mrizka">';
    dny.forEach(function (d) {
      var v = d.vydaje > 0 ? Math.max(4, d.vydaje / max * 100) : 1.5;
      html += '<button class="den-sloupec' + (d.den === dnesniDen ? ' dnes' : '') +
        '" data-den="' + d.den + '" title="' +
        esc(d.den + '. – ' + formatuj(d.vydaje) + (d.pocet ? ' (' + d.pocet + '×)' : '')) + '">' +
        '<span class="den-bar" style="height:' + v.toFixed(1) + '%"></span></button>';
    });
    if (klouzavy && klouzavy.length > 1) html += caraNadSloupci(klouzavy, dny.length, max);
    html += '</div><div class="dny-popisky">';
    // poslední den se popíše jen tehdy, když nesedne těsně vedle pětky
    var posledni = dny.length;
    var popisPosledni = (posledni % 5 > 1);
    dny.forEach(function (d) {
      var ukaz = (d.den === 1 || d.den % 5 === 0 || (d.den === posledni && popisPosledni));
      html += '<span class="den-popis">' + (ukaz ? d.den : '') + '</span>';
    });
    html += '</div>';
    if (klouzavy && klouzavy.length > 1) {
      html += '<div class="legenda"><span><i class="tecka" style="background:var(--s1)"></i>Útrata za den</span>' +
        '<span><i class="cara-vzorek cara-vzorek-prumer"></i>Klouzavý průměr 7 dní</span></div>';
    }
    if (prumer > 0) {
      html += '<p class="graf-pod">Průměr v den, kdy jste utráceli: <b>' +
        esc(formatuj(prumer)) + '</b> · dnů s výdajem: <b>' + dnu + '</b></p>';
    }
    return html;
  }

  /** Čára přes sloupce; null = v tom místě průměr ještě není. */
  function caraNadSloupci(hodnoty, n, max) {
    var d = '', tah = false;
    hodnoty.forEach(function (v, i) {
      if (v === null || v === undefined) { tah = false; return; }
      d += (tah ? 'L' : 'M') + ((i + 0.5) / n * 100).toFixed(2) + ' ' + (100 - v / max * 100).toFixed(2) + ' ';
      tah = true;
    });
    return '<svg class="cara-nad" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="' + d + '"/></svg>';
  }

  /** Dvanáct měsíců výdajů a přes ně klouzavý průměr. Čísla se čtou klepnutím. */
  function mesiceKlouzave(mesice, aktivni, okno, formatuj) {
    var max = 1;
    mesice.forEach(function (m) { max = Math.max(max, m.vydaje, m.prumer || 0); });
    return '<div class="osa-max">' + esc(formatuj(Math.round(max))) + '</div><div class="sl-mrizka">' +
      mesice.map(function (m, i) {
        return '<button class="sl' + (i === aktivni ? ' akt' : '') + (m.bezi ? ' bezi' : '') + '" data-mk="' + i +
          '" title="' + esc(m.popis + ' ' + m.rok + ' – ' + formatuj(Math.round(m.vydaje))) + '">' +
          '<span style="height:' + (m.vydaje / max * 100).toFixed(1) + '%"></span></button>';
      }).join('') + caraNadSloupci(mesice.map(function (m) { return m.prumer; }), mesice.length, max) +
      '</div>' + popiskySloupcu(mesice, aktivni) +
      '<div class="legenda"><span><i class="tecka" style="background:var(--s1)"></i>Výdaje</span>' +
      '<span><i class="cara-vzorek cara-vzorek-prumer"></i>Klouzavý průměr ' + okno + ' měs.</span></div>';
  }

  function popiskySloupcu(mesice, aktivni) {
    return '<div class="sl-popisky">' + mesice.map(function (m, i) {
      return '<span' + (i === aktivni ? ' class="akt"' : '') + '>' + esc(m.popis) + '</span>';
    }).join('') + '</div>';
  }

  /** Letos vedle loňska, měsíc po měsíci. */
  function rokyVedleSebe(v, aktivni, formatuj) {
    var max = 1;
    v.mesice.forEach(function (m) { max = Math.max(max, m.ted, m.loni); });
    return '<div class="osa-max">' + esc(formatuj(Math.round(max))) + '</div><div class="sl-mrizka">' +
      v.mesice.map(function (m, i) {
        return '<button class="sl sl-dva' + (i === aktivni ? ' akt' : '') + '" data-rk="' + i + '" title="' +
          esc(m.popis + ': ' + (v.rok - 1) + ' ' + formatuj(Math.round(m.loni)) + ', ' + v.rok + ' ' + formatuj(Math.round(m.ted))) + '">' +
          '<span class="sl-loni" style="height:' + (m.loni / max * 100).toFixed(1) + '%"></span>' +
          '<span style="height:' + (m.ted / max * 100).toFixed(1) + '%"></span></button>';
      }).join('') + '</div>' + popiskySloupcu(v.mesice, aktivni) +
      '<div class="legenda"><span><i class="tecka tecka-loni"></i>' + (v.rok - 1) + '</span>' +
      '<span><i class="tecka" style="background:var(--s1)"></i>' + v.rok + '</span></div>';
  }

  /**
   * Kategorie dvakrát pod sebou: teď (barevně) a dřív (šedě) na společném měřítku.
   * Rozdíl je slovy i znaménkem, barva ho jen podtrhuje.
   */
  function srovnaniRadky(polozky, klic, formatuj) {
    var max = 1;
    polozky.forEach(function (p) { max = Math.max(max, p.ted, p[klic]); });
    return polozky.map(function (p) {
      var r = Math.round(p.ted - p[klic]);
      var tr = Math.abs(r) < 1 ? 'stejně' : (r > 0 ? '+' : '−') + formatuj(Math.abs(r));
      return '<button class="srov" data-kat="' + esc(p.kat) + '">' +
        '<span class="srov-ikona" style="color:' + barva(p.barva) + '">' + global.FIkony.svg(p.ikona) + '</span>' +
        '<span class="srov-stred"><span class="srov-jmeno">' + esc(p.nazev) + '</span>' +
          '<span class="srov-pruh" style="width:' + (p.ted / max * 100).toFixed(1) + '%;background:' + barva(p.barva) + '"></span>' +
          '<span class="srov-pruh srov-drive" style="width:' + (p[klic] / max * 100).toFixed(1) + '%"></span></span>' +
        '<span class="srov-cisla"><b>' + esc(formatuj(Math.round(p.ted))) + '</b>' +
          '<i class="' + (r > 0 ? 'vic' : (r < 0 ? 'min' : '')) + '">' + esc(tr) + '</i></span></button>';
    }).join('');
  }

  /** Hodnota proti vloženému (investice i výhled). `popisky` jsou pod grafem. */
  function caraInvestic(body, popisky, formatuj, bezVlozeneho) {
    var S = 300, V = 120, max = 1;
    body.forEach(function (b) { max = Math.max(max, b.hodnota, bezVlozeneho ? 0 : b.vlozeno); });
    var hod = cesta(body.map(function (b) { return b.hodnota; }), S, V, max);
    return '<div class="osa-max">' + esc(formatuj(Math.round(max))) + '</div>' +
      '<svg class="cara-svg" viewBox="0 0 ' + S + ' ' + V + '" preserveAspectRatio="none" role="img" aria-label="Hodnota a vložené peníze">' +
      '<path class="cara-plocha" d="' + hod + ' L' + S + ' ' + V + ' L0 ' + V + ' Z"/>' +
      (bezVlozeneho ? '' : '<path class="cara-minule" d="' + cesta(body.map(function (b) { return b.vlozeno; }), S, V, max) + '"/>') +
      '<path class="cara-ted" d="' + hod + '"/></svg>' +
      '<div class="osa-kraje">' + popisky.map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('') + '</div>' +
      (bezVlozeneho ? '' : '<div class="legenda"><span><i class="cara-vzorek cara-vzorek-ted"></i>Hodnota</span>' +
      '<span><i class="cara-vzorek cara-vzorek-minule"></i>Vloženo</span></div>');
  }

  /** Body čáry na plátně 0 0 300 110. */
  function cesta(hodnoty, sirka, vyska, max) {
    if (!hodnoty.length) return '';
    return hodnoty.map(function (v, i) {
      var x = hodnoty.length > 1 ? i / (hodnoty.length - 1) * sirka : sirka / 2;
      var y = vyska - (max ? v / max : 0) * vyska;
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
  }

  /* ---------- čáry se stupnicí, po kterých jde jezdit prstem ---------- */

  /** Kulaté hodnoty stupnice od nuly (nebo od minusu) po vršek grafu. */
  function stupnice(min, max) {
    var hruby = ((max - min) || 1) / 3, rad = Math.pow(10, Math.floor(Math.log(hruby) / Math.LN10));
    var krok = [1, 2, 2.5, 5, 10].map(function (k) { return k * rad; }).filter(function (k) { return k >= hruby * 0.999; })[0];
    var od = Math.floor(min / krok + 1e-9), po = Math.ceil(max / krok - 1e-9), pole = [];
    for (var i = od; i <= po; i++) pole.push(i * krok);
    return pole.length > 1 ? pole : [0, krok];
  }

  function kratce(v) {
    var a = Math.abs(v), t = a >= 1e6 ? [v / 1e6, ' mil.'] : (a >= 1000 ? [v / 1000, ' tis.'] : [v, '']);
    return String(Math.round(t[0] * 100) / 100).replace('.', ',').replace('-', '−') + t[1];
  }

  /**
   * o.n = počet míst na ose, o.rady = [{ hodnoty, druh: 'ted' | 'minule', plocha }] (první je hlavní),
   * o.cteni[i] = HTML nad grafem pro místo i, o.vychozi = co se čte bez dotyku, o.popisky = [[i, text]].
   */
  function caraNaDotyk(o) {
    var vse = o.rady.reduce(function (a, r) { return a.concat(r.hodnoty); }, [0]);
    var st = stupnice(Math.min.apply(null, vse), Math.max.apply(null, vse.concat([1])));
    var dole = st[0], rozsah = st[st.length - 1] - dole;
    function x(i) { return o.n > 1 ? i / (o.n - 1) * 100 : 50; }
    function y(v) { return 100 - (v - dole) / rozsah * 100; }
    function d(h) {
      return h.map(function (v, i) { return (i ? 'L' : 'M') + (x(i) * 3).toFixed(1) + ' ' + (y(v) * 1.1).toFixed(1); }).join(' ');
    }
    var hlavni = o.rady[0].hodnoty, body = [];
    for (var i = 0; i < o.n; i++) body.push([+x(i).toFixed(2), i < hlavni.length ? +y(hlavni[i]).toFixed(2) : null]);
    var b = body[o.vychozi];
    return '<div class="cd" tabindex="0" role="group" aria-label="' + esc(o.popis) + '. Šipkami se čtou jednotlivé hodnoty." data-body="' +
      esc(JSON.stringify(body)) + '" data-cteni="' + esc(JSON.stringify(o.cteni)) + '" data-i="' + o.vychozi + '">' +
      '<div class="graf-cteni" aria-live="polite">' + o.cteni[o.vychozi] + '</div><div class="cd-plocha">' +
      st.map(function (v) { return '<span class="cd-linka" style="top:' + y(v).toFixed(2) + '%"><i>' + kratce(v) + '</i></span>'; }).join('') +
      '<div class="cd-plat"><svg class="cara-svg" viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden="true">' +
      o.rady.map(function (r) {
        if (!r.hodnoty.length) return '';
        var c = d(r.hodnoty), k = (x(r.hodnoty.length - 1) * 3).toFixed(1), z = (y(0) * 1.1).toFixed(1);
        return (r.plocha ? '<path class="cara-plocha" d="' + c + ' L' + k + ' ' + z + ' L0 ' + z + ' Z"/>' : '') +
          '<path class="cara-' + r.druh + '" d="' + c + '"/>';
      }).reverse().join('') + '</svg>' +
      '<span class="cd-svislice" style="left:' + b[0] + '%"></span>' +
      '<span class="cd-bod" style="left:' + b[0] + '%;top:' + (b[1] || 0) + '%"' + (b[1] === null ? ' hidden' : '') + '></span>' +
      '</div></div><div class="cd-osa">' + o.popisky.map(function (q) {
        return '<span style="left:' + x(q[0]).toFixed(2) + '%">' + esc(q[1]) + '</span>';
      }).join('') + '</div></div>';
  }

  function ctiMisto(cd, i) {
    var body = JSON.parse(cd.getAttribute('data-body'));
    i = Math.max(0, Math.min(body.length - 1, i));
    if (String(i) === cd.getAttribute('data-i')) return;
    cd.setAttribute('data-i', i);
    cd.querySelector('.graf-cteni').innerHTML = JSON.parse(cd.getAttribute('data-cteni'))[i];
    cd.querySelector('.cd-svislice').style.left = body[i][0] + '%';
    var bod = cd.querySelector('.cd-bod');
    bod.hidden = body[i][1] === null;
    bod.style.left = body[i][0] + '%'; bod.style.top = (body[i][1] || 0) + '%';
  }

  function ukazatel(e) {
    var cd = e.target.closest && e.target.closest('.cd-plocha') && e.target.closest('.cd');
    if (!cd) return;
    var r = cd.querySelector('.cd-plat').getBoundingClientRect();
    ctiMisto(cd, Math.round((e.clientX - r.left) / r.width * (JSON.parse(cd.getAttribute('data-body')).length - 1)));
  }
  document.addEventListener('pointerdown', ukazatel);
  document.addEventListener('pointermove', ukazatel);
  document.addEventListener('keydown', function (e) {
    var cd = e.target.classList && e.target.classList.contains('cd') ? e.target : null;
    var o = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (cd && o) { e.preventDefault(); ctiMisto(cd, +cd.getAttribute('data-i') + o); }
  });

  /**
   * Narůstající útrata: tenhle měsíc proti minulému na jedné ose.
   * Letošní čára končí u dneška, aby se nedělalo, že měsíc je hotový.
   */
  function caraKumulativne(data, doDne, formatuj) {
    var ted = data.ted.slice(0, doDne), maMinuly = data.minule[data.minule.length - 1] > 0;
    // oba měsíce na stejné ose dnů, aby běžící měsíc končil dneškem a ne pravým okrajem
    var n = Math.max(data.ted.length, data.minule.length), cteni = [], popisky = [];
    function f(v) { return esc(formatuj(Math.round(v))); }
    for (var i = 0; i < n; i++) {
      var m = data.minule[Math.min(i, data.minule.length - 1)], pred = esc(data.popisMinule.toLowerCase());
      cteni.push('<b>K ' + (i + 1) + '. dni' + (i < ted.length ? ': ' + f(ted[i]) : '') + '</b>' +
        (maMinuly ? '<br>' + pred + ' ' + f(m) + (i < ted.length ? ', ' + (Math.round(ted[i] - m) === 0 ? 'stejně'
          : 'teď o ' + f(Math.abs(ted[i] - m)) + (ted[i] > m ? ' víc' : ' míň')) : '') : ''));
      if (i === 0 || (i + 1) % 10 === 0) popisky.push([i, (i + 1) + '.']);
    }
    var rady = [{ hodnoty: ted, druh: 'ted', plocha: true }];
    if (maMinuly) rady.push({ hodnoty: data.minule, druh: 'minule' });
    return caraNaDotyk({ popis: 'Jak útrata narůstá během měsíce', n: n, rady: rady, cteni: cteni, vychozi: Math.max(0, ted.length - 1), popisky: popisky }) +
      (maMinuly ? '<div class="legenda"><span><i class="cara-vzorek cara-vzorek-ted"></i>Tento měsíc</span>' +
        '<span><i class="cara-vzorek cara-vzorek-minule"></i>' + esc(data.popisMinule) + '</span></div>' : '');
  }

  /** Vývoj zůstatku ke konci měsíců – jedna čára s podbarvením. */
  function caraZustatku(mesice, formatuj) {
    var n = mesice.length;
    return caraNaDotyk({
      popis: 'Vývoj zůstatku na účtech', n: n, vychozi: n - 1,
      rady: [{ hodnoty: mesice.map(function (m) { return m.zustatek; }), druh: 'ted', plocha: true }],
      popisky: mesice.map(function (m, i) { return [i, m.popis]; }).filter(function (q, i) { return (n - 1 - i) % 2 === 0; }),
      cteni: mesice.map(function (m, i) {
        var r = i ? Math.round(m.zustatek - mesice[i - 1].zustatek) : 0;
        return '<b>' + global.FData.MESICE[m.mesic] + ' ' + m.rok + ': ' + esc(formatuj(Math.round(m.zustatek))) + '</b><br>' +
          (i ? (r === 0 ? 'beze změny' : (r > 0 ? 'přibylo ' : 'ubylo ') + esc(formatuj(Math.abs(r)))) + ' proti měsíci předtím' : 'první měsíc v grafu');
      })
    });
  }

  var SRAFA = 'repeating-linear-gradient(45deg,rgba(255,255,255,.45) 0 3px,rgba(255,255,255,0) 3px 7px)';

  /** Měsíce složené z kategorií; seznam pod grafem je legenda i čísla vybraného měsíce. */
  function kategorieMesicu(v, aktivni, formatuj) {
    var max = 1, pouzite = {}, a = v.mesice[aktivni];
    v.mesice.forEach(function (m) { max = Math.max(max, m.celkem); });
    // odstínů je osm, kategorií víc: druhá se stejnou barvou dostane šrafu
    var vzhled = v.kategorie.map(function (k) {
      var st = 'background-color:' + (k.ostatni ? 'var(--ink-3)' : barva(k.barva));
      if (!k.ostatni && pouzite[k.barva]) st += ';background-image:' + SRAFA;
      pouzite[k.barva] = true;
      return st;
    });
    return '<div class="graf-cteni"><b>' + esc(a.nazev) + ': ' + esc(formatuj(Math.round(a.celkem))) + '</b><br>klepněte na měsíc nebo na kategorii</div>' +
      '<div class="osa-max">' + esc(formatuj(Math.round(max))) + '</div><div class="sl-mrizka">' + v.mesice.map(function (m, i) {
        return '<button class="sl sl-sloz' + (i === aktivni ? ' akt' : '') + '" data-ks="' + i + '" aria-label="' +
          esc(m.nazev + ', ' + formatuj(Math.round(m.celkem))) + '"><span class="sloz" style="height:' + (m.celkem / max * 100).toFixed(1) + '%">' +
          v.kategorie.map(function (k, j) {
            return m.casti[j] > 0 ? '<i style="flex-grow:' + m.casti[j].toFixed(2) + ';' + vzhled[j] + '"></i>' : '';
          }).join('') + '</span></button>';
      }).join('') + '</div>' + popiskySloupcu(v.mesice, aktivni) + '<div class="sloz-seznam">' + v.kategorie.map(function (k, j) {
        return '<button class="sloz-radek"' + (k.ostatni || !a.casti[j] ? ' disabled' : '') + ' data-ks-kat="' + esc(k.kat) + '"><i style="' + vzhled[j] + '"></i><span>' +
          esc(k.nazev) + '</span><em>' + (a.celkem ? Math.round(a.casti[j] / a.celkem * 100) : 0) + ' %</em><b>' +
          esc(formatuj(Math.round(a.casti[j]))) + '</b></button>';
      }).join('') + '</div>';
  }

  /** Sedm sloupců podle dne v týdnu. */
  function sloupceTydne(dny, formatuj) {
    var max = Math.max.apply(null, dny.map(function (d) { return d.vydaje; }).concat([1]));
    var nej = 0;
    dny.forEach(function (d, i) { if (d.vydaje > dny[nej].vydaje) nej = i; });
    var html = '<div class="tyden-mrizka">';
    dny.forEach(function (d, i) {
      var v = d.vydaje > 0 ? Math.max(4, d.vydaje / max * 100) : 1.5;
      html += '<div class="tyden-sloupec" title="' + esc(d.popis + ' – ' + formatuj(d.vydaje)) + '">' +
        '<span class="tyden-bar' + (i === nej && d.vydaje > 0 ? ' nej' : '') +
          '" style="height:' + v.toFixed(1) + '%"></span>' +
        '<span class="den-popis">' + esc(d.popis) + '</span></div>';
    });
    html += '</div>';
    if (dny[nej].vydaje > 0) {
      html += '<p class="graf-pod">Nejvíc utrácíte v <b>' +
        ['pondělí', 'úterý', 'středu', 'čtvrtek', 'pátek', 'sobotu', 'neděli'][nej] +
        '</b> – ' + esc(formatuj(dny[nej].vydaje)) + '.</p>';
    }
    return html;
  }

  global.FGrafy = {
    barva: barva,
    prstenec: prstenec,
    sloupceDnu: sloupceDnu,
    caraInvestic: caraInvestic,
    mesiceKlouzave: mesiceKlouzave,
    rokyVedleSebe: rokyVedleSebe,
    srovnaniRadky: srovnaniRadky,
    caraKumulativne: caraKumulativne,
    caraZustatku: caraZustatku,
    kategorieMesicu: kategorieMesicu,
    sloupceTydne: sloupceTydne,
    esc: esc,
    slozDily: slozDily,
    pruhPodilu: pruhPodilu,
    seznamKategorii: seznamKategorii,
    grafMesicu: grafMesicu
  };

})(window);
