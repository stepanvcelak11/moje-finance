# -*- coding: utf-8 -*-
"""
Ukázková data: nesmí se dotknout skutečných.

Spuštění:  python test-ukazka.py
Na konci vypíše POTIZE: 0, když je všechno v pořádku.
"""
import sys, io, os, json, base64, zlib, subprocess, tempfile, http.server, socketserver, threading, functools
from playwright.sync_api import sync_playwright
import test_hodiny

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8782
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

    ADR = "http://127.0.0.1:%d/index.html" % PORT

    def ev(x): return page.evaluate(x)
    def snimek(n):
        if SNIMKY: page.screenshot(path=os.path.join(SNIMKY, n), full_page=True)
    def jdi(k): page.click(".nav-tl[data-jdi='%s']" % k); page.wait_for_timeout(250)
    def ano(): page.click("#dialog-ano"); page.wait_for_timeout(250)

    page.goto(ADR); page.wait_for_timeout(500)
    def disk(): return ev("JSON.stringify(Object.keys(localStorage).sort().map(function(k){return [k,localStorage.getItem(k)]}))")
    ev("FData.pridejTransakci({datum:FData.dnesISO(),castka:777,typ:'vydaj',kat:'k-jine',ucet:'u-karta',ucetDo:null,pozn:'Skutecna'}), FData.ulozHned()")
    page.reload(); page.wait_for_timeout(500)
    ev("FData.ulozHned()")   # interni znacky, ktere si appka po nacteni doplnuje sama
    pred = disk()
    jdi("nastaveni"); page.click("#karta-ukazka [data-akce='ukazka']"); page.wait_for_timeout(400)
    kontrola("ukazka bezi", ev("FData.jeUkazka()") and page.is_visible("#pruh-ukazky") and page.is_visible("#pohled-prehled"))
    kontrola("skutecna data nejsou videt", "Skutecna" not in ev("FData.doJson()") and ev("FData.stav().transakce.length") > 300)
    kontrola("hlidac ma co ukazat", set(["dvakrat", "zdrazeni"]) <= set(ev("FRozbory.hlidac().map(function(x){return x.druh})")), ev("FRozbory.hlidac().map(function(x){return x.druh})"))
    kontrola("vyhled, dluhy, stitky, investice", ev("!!FRozbory.vyhled().vyplata && FRozbory.dluhy().length===2 && FRozbory.stitky().length>=1 && FData.souhrnInvestic().hodnota>60000"))
    kontrola("zustatky vypadaji rozumne", ev("FData.bezneUcty().every(function(u){var z=FData.zustatekUctu(u.id);return z>0&&z<200000})"), ev("FData.stav().ucty.map(function(u){return [u.id,FData.zustatekUctu(u.id)]})"))
    kontrola("nic z budoucnosti", ev("FData.stav().transakce.every(function(t){return t.datum<=FData.dnesISO()})"))
    snimek("uk1.png")
    # ---------- grafy ----------
    kontrola("grafy jsou na Prehledu", page.is_visible("#karta-grafy .cara-ted") and page.is_visible("#karta-grafy .cd-linka"))
    dnes = ev("new Date().getDate()"); kontrola("cte se dnesek", "K %d. dni" % dnes in txt("#graf-nahled"), txt("#graf-nahled")[:60])
    page.locator("#graf-nahled .cd-plocha").scroll_into_view_if_needed()
    r = page.locator("#graf-nahled .cd-plat").bounding_box()
    page.mouse.move(r["x"] + 1, r["y"] + 40); page.mouse.down(); page.wait_for_timeout(50)
    kontrola("prst na kraji cte 1. den", "K 1. dni" in txt("#graf-nahled") and ev("FData.kumulativne(new Date().getFullYear(),new Date().getMonth()).ted[0]") > 0, txt("#graf-nahled")[:60])
    page.mouse.up(); page.focus("#graf-nahled .cd"); page.keyboard.press("ArrowRight"); kontrola("sipka cte 2. den", "K 2. dni" in txt("#graf-nahled"))
    page.click("[data-nahled='zustatek']"); kontrola("zustatek sedi s uctem", ev("FData.zustatkyMesicu(new Date().getFullYear(),new Date().getMonth(),12)[11].zustatek") == ev("FData.bezneUcty().reduce(function(a,u){return a+FData.zustatekUctu(u.id)},0)") and page.is_visible("#graf-nahled .cara-plocha"))
    page.click("[data-nahled='prijmy']"); page.click("#graf-nahled [data-mesic='2']"); kontrola("prijmy a vydaje klepnutim", "42" in txt("#graf-nahled .mesice-cteni"), txt("#graf-nahled .mesice-cteni"))
    page.click("#karta-grafy [data-jdi='grafy']"); page.wait_for_timeout(300)
    kontrola("zustatek a prijmy nejsou schovane", page.is_visible("#graf-zustatek .cd") and page.is_visible("#graf-mesice .mesic-bar"))
    kontrola("casti daji dohromady mesic", ev("FData.kategorieMesicu(new Date().getFullYear(),new Date().getMonth(),6).mesice.every(function(m){return m.celkem>0&&Math.abs(m.casti.reduce(function(a,b){return a+b},0)-m.celkem)<.01})"))
    page.click("[data-ks='3']"); m3 = ev("FData.kategorieMesicu(new Date().getFullYear(),new Date().getMonth(),6).mesice[3]")
    kontrola("klepnuti cte mesic", m3["nazev"] in txt("#graf-kat-mesice .graf-cteni"))
    kontrola("grafy nepretekaji", ev("document.documentElement.scrollWidth - innerWidth") <= 0)
    page.click(".sloz-radek >> nth=1"); page.wait_for_timeout(300)
    kontrola("kategorie vede do historie toho mesice", page.is_visible("#pohled-historie") and m3["nazev"] in txt("#mesic-nazev") and page.is_visible("#filtr-aktivni"), txt("#mesic-nazev"))
    page.click("#mesic-vpred"); page.click("#mesic-vpred")
    jdi("ucty"); snimek("uk2.png"); page.click("[data-majetek='plany']"); page.wait_for_timeout(200); snimek("uk3.png")
    jdi("nastaveni"); kontrola("nebezpecne veci schovane", not any(page.is_visible(x) for x in ("#karta-zabezpeceni", "#karta-data", "#karta-posta", "#karta-ukazka")))
    # zapis, mazani a prime pokusy o zmenu
    jdi("prehled"); page.click("#tl-pridat"); page.wait_for_timeout(300)
    for z in "55": page.click(".kalk [data-k='%s']" % z) if page.query_selector(".kalk [data-k='%s']" % z) else page.click(".kalk button:text-is('%s')" % z)
    page.click("#zaznam-ulozit"); page.wait_for_timeout(300)
    kontrola("v ukazce jde zapisovat", ev("FData.stav().transakce.some(function(t){return t.castka===55})"))
    ev("FData.smazTransakci(FData.stav().transakce[0].id); FData.vymazVse(); FZamek.zapniZamek(); try{FData.nactiZalohu('{\"transakce\":[]}')}catch(e){}; FData.ulozHned(); 0")
    page.wait_for_timeout(400)
    kontrola("ulozeni v telefonu se nezmenilo", disk() == pred)
    page.evaluate("location.hash='#davka=j.e30'"); page.wait_for_timeout(300)
    kontrola("odkaz z e-mailu ukazku nerusi", page.is_hidden("#prekryv-posta") and ev("FData.jeUkazka()"))
    page.click("#pruh-ukazky button"); page.wait_for_timeout(300)
    kontrola("konec ukazky vrati skutecna data", ev("FData.stav().transakce.map(function(t){return t.pozn}).join()") == "Skutecna" and page.is_hidden("#pruh-ukazky"))
    ev("FData.ulozHned()"); kontrola("a beze zmeny", disk() == pred)
    ev("FUkazka.zapni()"); page.reload(); page.wait_for_timeout(500)
    kontrola("po restartu skutecna data", not ev("FData.jeUkazka()") and ev("FData.stav().transakce.length") == 1)

    # ---------- se zamkem ----------
    def pin(c, ok=False):
        for z in c: page.click("#klavesnice [data-kl='%s']" % z)
        if ok: page.click("#klavesnice [data-kl='ok']")
        page.wait_for_timeout(250)
    ev("FZamek.zapniZamek(), 0"); page.wait_for_timeout(200); pin("2580", True); pin("2580", True)
    page.wait_for_selector("#zamek", state="hidden", timeout=20000); page.wait_for_timeout(300)
    ev("FUkazka.zapni()"); page.wait_for_timeout(500); pred = disk()
    ev("FData.pridejTransakci({datum:FData.dnesISO(),castka:1,typ:'vydaj',kat:'k-jine',ucet:'u-karta',ucetDo:null,pozn:''}), FData.ulozHned(), FZamek.zamkni(), 0"); page.wait_for_timeout(500)
    kontrola("zamknuti ukazku neulozi", page.is_visible("#zamek") and disk() == pred and page.is_hidden("#pruh-ukazky"))
    pin("2580"); page.wait_for_selector("#zamek", state="hidden", timeout=20000); page.wait_for_timeout(400)
    kontrola("po odemceni je zase ukazka", ev("FData.jeUkazka()") and page.is_visible("#pruh-ukazky"))
    page.click("#pruh-ukazky button"); page.wait_for_timeout(300)
    page.reload(); page.wait_for_timeout(500); pin("2580"); page.wait_for_selector("#zamek", state="hidden", timeout=20000)
    kontrola("skutecna data pod zamkem prezila", ev("FData.stav().transakce.map(function(t){return t.pozn}).join()") == "Skutecna")
    b.close()

    # ---------- ukazka dava smysl v kterykoli den ----------
    b = p.chromium.launch()
    for d in ("2027-01-02", "2027-03-01", "2027-08-15", "2028-02-29"):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="cs-CZ"); test_hodiny.nastav(ctx, d)
        page = ctx.new_page(); page.on("pageerror", lambda e: chyby.append("pageerror: " + str(e)))
        page.goto(ADR); page.wait_for_timeout(300); page.click("#karta-start [data-akce='ukazka']"); page.wait_for_timeout(300)
        r = ev("[FData.souhrn(FData.vMesici(new Date().getFullYear(),new Date().getMonth())).vydaje, FData.zustatekUctu('u-karta'), FRozbory.hlidac().length]")
        kontrola("ukazka " + d, r[0] > 0 and 0 < r[1] < 200000 and r[2] >= 1, r)
        if d != "2027-08-15": kontrola("hlavni cislo v plusu " + d, page.query_selector(".hero-dnes-mod") is not None and page.query_selector(".hero-pres") is None, txt("#karta-hero")[:80])
        snimek("uk-%s.png" % d)
        ctx.close()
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
