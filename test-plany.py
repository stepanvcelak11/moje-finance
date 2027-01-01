# -*- coding: utf-8 -*-
"""
Plány a investice.

Spuštění:  python test-plany.py
Na konci vypíše POTIZE: 0, když je všechno v pořádku.
"""
import sys, io, os, json, base64, zlib, subprocess, tempfile, http.server, socketserver, threading, functools
from playwright.sync_api import sync_playwright
import test_hodiny

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8780
SNIMKY = os.environ.get('SNIMKY')   # složka pro snímky obrazovky, jinak se nedělají

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")


class Obsluha(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 128


srv = Server(("127.0.0.1", PORT), functools.partial(Obsluha, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()

chyby, potiz = [], []


def kontrola(popis, podminka, detail=""):
    if not podminka:
        potiz.append(popis + " " + str(detail))
    print("%s %s %s" % ("OK " if podminka else "CHYBA", popis, detail if not podminka else ""))


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True,
                        is_mobile=True, device_scale_factor=2, locale="cs-CZ")
    test_hodiny.nastav(ctx)
    page = ctx.new_page()
    page.on("console", lambda m: chyby.append(m.type + ": " + m.text) if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: chyby.append("pageerror: " + str(e)))

    def txt(sel):
        return page.inner_text(sel).replace(" ", " ").replace(" ", " ")

    page.goto("http://127.0.0.1:%d/index.html" % PORT); page.wait_for_timeout(600)
    page.evaluate("""(function(){ ['06','07','08'].forEach(function(m){
      FData.pridejTransakci({datum:'2026-'+m+'-10',castka:40000,typ:'prijem',kat:'p-vyplata',ucet:'u-karta',ucetDo:null,pozn:''});
      FData.pridejTransakci({datum:'2026-'+m+'-12',castka:30000,typ:'vydaj',kat:'k-bydleni',ucet:'u-karta',ucetDo:null,pozn:''}); });
      FData.ulozHned(); })()""")

    def ev(x): return page.evaluate(x)
    def uloz(): page.click("#dialog-ano"); page.wait_for_timeout(250)
    def cast(c): page.click("[data-majetek='%s']" % c); page.wait_for_timeout(200)
    def snimek(n):
        if SNIMKY: page.screenshot(path=os.path.join(SNIMKY, n), full_page=True)
    def souhrn(): return ev("(function(){var s=FData.souhrnInvestic();return [s.vlozeno,s.hodnota]})()")

    # ---------- plany ----------
    page.click(".nav-tl[data-jdi='ucty']"); page.wait_for_timeout(200)
    cast("plany")
    kontrola("bez planu napoveda", "Na co si chcete" in txt("#majetek-plany"))
    page.click("[data-novy-plan='rezerva']"); page.wait_for_timeout(200)
    kontrola("rezerva = 3 mesice vydaju", page.input_value("#d-cil") == "90000", page.input_value("#d-cil"))
    page.fill("#d-termin", "2027-03"); page.fill("#d-mam", "30000"); uloz()
    kontrola("60 000 za 6 mesicu = 10 000", "10 000 Kč měsíčně" in txt("#majetek-plany") and "březnu 2027" in txt("#majetek-plany"), txt("#majetek-plany"))
    kontrola("akorat vychazi", "Vychází to přesně" in txt("#majetek-plany"), txt("#majetek-plany"))
    page.click("[data-novy-plan='']"); page.wait_for_timeout(200)
    page.fill("#d-nazev", "<b>Kolo</b>"); uloz()
    kontrola("bez castky neulozi", page.is_visible("#prekryv-dialog"))
    page.fill("#d-cil", "20000"); page.select_option("#d-ucet", "u-sporici"); page.fill("#d-termin", "2026-11"); uloz()
    t = txt("#majetek-plany")
    kontrola("vic planu nez penez", "Chybí 10 000 Kč měsíčně" in t, t)
    kontrola("nazev jako text", "<b>Kolo</b>" in t)
    ev("FData.pridejTransakci({datum:'2026-09-19',castka:20000,typ:'prevod',kat:null,ucet:'u-karta',ucetDo:'u-sporici',pozn:''}), FData.ulozHned()")
    page.click(".nav-tl[data-jdi='prehled']"); page.wait_for_timeout(200)
    kontrola("na prehledu jen nesplnene", "Železná rezerva" in txt("#karta-plany") and "Kolo" not in txt("#karta-plany"))
    page.click("#plany-prehled .plan"); page.wait_for_timeout(200)
    kontrola("z prehledu na plany", page.is_visible("#majetek-plany") and "Splněno" in txt("#majetek-plany"))
    snimek("plany.png")
    page.click("[data-plan] >> nth=1"); page.wait_for_timeout(200); page.click("#d-smaz"); page.wait_for_timeout(200)
    kontrola("plan smazan", ev("FData.stav().cile.length") == 1)
    page.click(".hlaska-zpet"); page.wait_for_timeout(200)
    kontrola("smazani jde vratit", ev("FData.stav().cile.length") == 2)

    # ---------- investice ----------
    cast("investice")
    page.click("[data-nova-investice]"); page.wait_for_timeout(200)
    page.fill("#d-nazev", "Portu"); page.click(".podrobnosti summary >> visible=true"); page.fill("#d-vlozeno", "50000"); page.fill("#d-hodnota", "55000"); uloz()
    kontrola("vlozeno a hodnota", souhrn() == [50000, 55000], souhrn())
    kontrola("zisk 10 %", "10,0 %" in txt("#majetek-investice"), txt("#majetek-investice"))
    na = ev("FData.celkovyZustatek()"); vyd = ev("FData.souhrn(FData.vMesici(2026,8)).vydaje")
    page.click("[data-vklad]"); page.wait_for_timeout(300)
    for z in "2000": page.click("[data-kalk='%s']" % z)
    page.click("[data-kalk='ok']"); page.wait_for_timeout(400)
    kontrola("vklad zvedne oboje, zisk ne", souhrn() == [52000, 57000], souhrn())
    kontrola("vklad ubere z uctu a neni vydaj", ev("FData.celkovyZustatek()") == na - 2000 and ev("FData.souhrn(FData.vMesici(2026,8)).vydaje") == vyd)
    # starsi vklad nacteny pozdeji uz je v zadanem souctu
    idp = ev("FData.investice()[0].id")
    page.evaluate("id => FData.pridejTransakci({datum:'2026-08-15',castka:3000,typ:'prevod',kat:null,ucet:'u-karta',ucetDo:id,pozn:''})", idp)
    kontrola("starsi vklad se nezapocte dvakrat", souhrn() == [52000, 57000], souhrn())
    page.click("[data-nova-investice]"); page.wait_for_timeout(200)
    page.fill("#d-nazev", "Krypto"); page.click(".podrobnosti summary >> visible=true"); page.fill("#d-vlozeno", "10000"); page.fill("#d-hodnota", "8000"); uloz()
    page.click("#tl-hodnoty"); page.wait_for_timeout(200)
    page.fill("#d-h0", "60000"); uloz()
    kontrola("hodnoty naraz", souhrn() == [62000, 68000], souhrn())
    kontrola("ztrata je videt", "−2 000 Kč (−20,0 %)" in txt("#majetek-investice"), txt("#majetek-investice"))
    snimek("investice.png")
    kontrola("nepreteka", ev("document.documentElement.scrollWidth - innerWidth") <= 0)
    page.click("[data-investice='%s']" % idp); page.wait_for_timeout(200)
    page.fill("#d-vlozeno", "51000"); uloz()
    kontrola("oprava vlozeneho nemeni hodnotu", souhrn() == [61000, 68000], souhrn())

    # ---------- vyhled ----------
    h = 0.0
    r = 1.06 ** (1 / 12) - 1
    for _ in range(120): h = h * (1 + r) + 1000
    kontrola("vypocet narustu", abs(ev("FData.narust(0,1000,6,10)[10].hodnota") - h) < .01)
    page.fill("[data-vyhled='roku']", "3"); page.fill("[data-vyhled='start']", "0"); page.fill("[data-vyhled='mesicne']", "1000"); page.fill("[data-vyhled='vynos']", "0")
    kontrola("vyhled se prepocita", "Za 3 roky" in txt("#vyhled") and "36 000 Kč" in txt("#vyhled"), txt("#vyhled"))
    page.fill("[data-vyhled='vynos']", "abc"); kontrola("nesmysl slusne", "Zadejte" in txt("#vyhled"))

    # ---------- investice se neplete jinam ----------
    page.click("#tl-pridat"); page.wait_for_timeout(300)
    kontrola("u vydaje se investice nenabizi", "Portu" not in page.inner_html("#vyber-uctu"))
    page.reload(); page.wait_for_timeout(600)
    kontrola("prezije restart", souhrn() == [61000, 68000] and ev("FData.stav().cile.length") == 2)
    kontrola("zaloha a obnova", ev("(function(){var j=FData.doJson(); FData.nactiZalohu(j); return FData.stav().cile.length + FData.investice().length})()") == 4)
    z = ev("FData.zustatkyMesicu(2026,8,1)[0].zustatek")
    kontrola("graf zustatku bez investic", z == ev("FData.celkovyZustatek()"), z)

    # ---------- vklad k brokerovi z e-mailu ----------
    # umele hodiny zacinaji po kazdem nacteni znovu ve 12:00, skutecne by bezely dal
    ev("FData.investice().forEach(function(u){u.odCas=0;u.hodnoty.forEach(function(h){h.v=2})}), FData.stav().transakce.forEach(function(t){t.vytvoreno=1})")
    d = {"v": 1, "p": [{"id": "i1", "d": "2026-09-20", "c": -1500, "n": "Portu", "u": "rb", "na": "inv:Portu"},
                       {"id": "i2", "d": "2026-09-18", "c": -700, "n": "XTB", "u": "rb", "na": "inv:XTB"}]}
    page.evaluate("h => { location.hash = h; }", "#davka=j." + base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("="))
    page.wait_for_timeout(500)
    kontrola("broker poznan, novy se zalozi", page.eval_on_selector("[data-postaucet='inv:Portu']", "e => e.value") == idp and
             page.eval_on_selector("[data-postaucet='inv:XTB']", "e => e.value") == "+")
    page.click("#posta-zapsat"); page.wait_for_timeout(400)
    kontrola("vklady z e-mailu pricteny", souhrn() == [62500, 70200], souhrn())
    kontrola("XTB je investice", ev("FData.investice().length") == 3)

    # ---------- jen odhad: kolik kde mam, dal podle pohybu na uctu ----------
    ev("""(function(){var s=FData.stav(); s.transakce=[]; s.cile=[]; s.ucty=FData.bezneUcty(); FData.ulozHned();})()""")
    page.reload(); page.wait_for_timeout(600)
    page.click(".nav-tl[data-jdi='ucty']"); cast("investice")
    for n, c in (("Akcie", "80000"), ("XTB", "20000")):
        page.click("[data-nova-investice]"); page.wait_for_timeout(200)
        page.fill("#d-nazev", n); page.fill("#d-hodnota", c); uloz()
    t = txt("#majetek-investice")
    kontrola("bez zisku a ztraty", "Zisk" not in t and "Ztráta" not in t and "100 000 Kč" in t, t)
    # vcerejsi zadani, dnesni pohyby
    ev("FData.investice().forEach(function(u){u.od='2026-08-31';u.hodnoty[0].d='2026-08-31'}), FData.ulozHned()")
    def vypis(radky):
        csv = "Datum;Částka;Měna;Název protiúčtu\n" + "".join("%s;%s;CZK;%s\n" % r for r in radky)
        page.click(".nav-tl[data-jdi='ucty']"); cast("ucty")
        page.click("#pohled-ucty [data-akce='import']"); page.wait_for_timeout(300)
        page.click("[data-impucet='u-karta']")
        page.set_input_files("#pole-vypis", {"name": "a.csv", "mimeType": "text/csv", "buffer": csv.encode()}); page.wait_for_timeout(700)
    def zapis():
        page.click("#import-zapsat"); page.wait_for_timeout(400); page.click("#dialog-ne"); page.wait_for_timeout(200)
    vypis([("01.09.2026", "-3000,00", "XTB S.A."), ("02.09.2026", "-2000,00", "Lynx Broker"), ("03.09.2026", "1000,00", "XTB S.A."), ("04.09.2026", "-300,00", "Lidl")])
    t = txt("#import-telo")
    kontrola("XTB poznano podle nazvu", "Přesun → XTB" in t and "Přesun z: XTB" in t, t)
    i = page.evaluate("[].filter.call(document.querySelectorAll('#import-telo .imp-radek'), function(r){return /Lynx/i.test(r.textContent)})[0].querySelector('[data-impkat]').getAttribute('data-impkat')")
    page.click("#import-telo [data-impkat='%s']" % i); page.wait_for_timeout(200)
    page.click("[data-impvyber='__ucet:%s']" % ev("FData.investice()[0].id")); page.wait_for_timeout(200)
    zapis()
    def hod(): return ev("FData.investice().map(function(u){return FData.zustatekUctu(u.id)})")
    kontrola("castky upraveny podle uctu", hod() == [82000, 22000], hod())
    kontrola("vydaj je jen Lidl", ev("FData.souhrn(FData.vMesici(2026,8)).vydaje") == 300)
    vypis([("15.09.2026", "-2500,00", "Lynx Broker")])
    kontrola("podruhe uz to vi samo", "Přesun → Akcie" in txt("#import-telo"), txt("#import-telo"))
    zapis()
    kontrola("dalsi vklad pricten", hod() == [84500, 22000], hod())
    d = {"v": 1, "p": [{"id": "l1", "d": "2026-09-18", "c": -500, "n": "Lynx Broker", "k": "k-jine", "u": "rb"}]}
    page.evaluate("h => { location.hash = h; }", "#davka=j." + base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("="))
    page.wait_for_timeout(500); page.click("#posta-zapsat"); page.wait_for_timeout(300)
    kontrola("pozna to i z e-mailu", hod() == [85000, 22000], hod())
    page.click(".nav-tl[data-jdi='ucty']"); cast("investice")
    kontrola("letos pridano", "7 000 Kč" in txt("#majetek-investice .cisla"), txt("#majetek-investice .cisla"))
    page.wait_for_timeout(300)
    if SNIMKY: page.screenshot(path=os.path.join(SNIMKY, "odhad.png"))

    b.close()

srv.shutdown()
print("\n--- konzole ---")
for c in chyby:
    print(c)
print("\n--- vysledek ---")
print("POTIZE: %d" % len(potiz))
for t in potiz:
    print(" ! " + t)
sys.exit(1 if potiz or chyby else 0)
