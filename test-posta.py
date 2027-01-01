# -*- coding: utf-8 -*-
"""
Platby z e-mailu (odkaz #davka=) a srovnání měsíců a let.

Spuštění:  python test-posta.py
Na konci vypíše POTIZE: 0, když je všechno v pořádku.
"""
import sys, io, os, json, base64, zlib, subprocess, tempfile, http.server, socketserver, threading, functools
from playwright.sync_api import sync_playwright
import test_hodiny

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8779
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

    def odkaz(d):
        c = zlib.compressobj(9, zlib.DEFLATED, -15)
        b = c.compress(json.dumps(d).encode()) + c.flush()
        return "#davka=z." + base64.urlsafe_b64encode(b).decode().rstrip("=")

    def otevri(h):
        page.evaluate("h => { location.hash = h; }", h); page.wait_for_timeout(500)

    def pocet():
        return page.evaluate("FData.stav().transakce.length")

    DAVKA = {"v": 1, "od": "2026-08-20", "do": "2026-09-19", "p": [
        {"id": "rb-1", "d": "2026-09-02", "c": -512.4, "n": "Albert", "k": "k-potraviny", "u": "rb", "j": 1},
        {"id": "rb-2", "d": "2026-09-03", "c": -2490, "n": "Alza", "k": "k-elektronika", "u": "rb", "j": 1, "pol": [
            {"n": "Sluchátka", "c": 1990, "k": "k-elektronika"}, {"n": "Prací gel", "c": 401, "k": "k-domacnost"}]},
        {"id": "cr-1", "d": "2026-09-10", "c": 42000, "n": "Zaměstnavatel", "k": "p-vyplata", "u": "creditas", "j": 1},
        {"id": "rb-3", "d": "2026-09-11", "c": -5000, "n": "Převod", "u": "rb", "na": "creditas"},
        {"id": "rb-4", "d": "2026-09-12", "c": -333, "n": "<img src=x onerror=window.zle=1>", "k": "neni", "u": "rb"},
        {"id": "rb-5", "d": "2026-09-13", "c": -150, "n": "Kavárna", "k": "k-restaurace", "u": "rb", "j": 1},
        {"id": "rb-6", "d": "2026-02-31", "c": -10, "n": "Vadné datum", "u": "rb"}]}

    page.goto(ADR); page.wait_for_timeout(600)
    # kavárna už je zapsaná ručně o den dřív
    page.evaluate("""FData.pridejTransakci({datum:'2026-09-12',castka:150,typ:'vydaj',kat:'k-restaurace',ucet:'u-karta',ucetDo:null,pozn:'Kafe'}); FData.ulozHned()""")

    # ---------- odkaz otevre potvrzeni, nic se nezapise samo ----------
    page.goto("about:blank"); page.goto(ADR + odkaz(DAVKA)); page.wait_for_timeout(900)
    kontrola("odkaz otevre potvrzeni", page.is_visible("#prekryv-posta"))
    kontrola("bez potvrzeni nic nezapsano", pocet() == 1, pocet())
    kontrola("platby zmizely z adresy", "davka" not in page.url, page.url)
    t = txt("#posta-telo")
    kontrola("vadny radek ohlasen", "1× se platba nedala přečíst" in t, t[:300])
    kontrola("polozky z Alzy i s rozdilem", "Sluchátka" in t and "Doprava a ostatní 99" in " ".join(t.split()), t)
    kontrola("cizi HTML se nespusti", page.evaluate("window.zle") is None and "<img" in t)
    kontrola("nejiste zvlast", "mrkněte na to (1)" in t.lower(), t)
    kontrola("rucne zapsana kavarna odskrtnuta", "možná už zapsané (1)" in t.lower(), t)
    kontrola("druha banka nabidne zalozit ucet", page.eval_on_selector("[data-postaucet=creditas]", "e => e.value") == "+")
    page.screenshot(path=os.path.join(SNIMKY, "posta.png")) if SNIMKY else None
    page.select_option("#posta-telo [data-postakat='4']", "k-sport"); page.wait_for_timeout(150)
    kontrola("tlacitko pocita", "Zapsat 5" in txt("#posta-zapsat"), txt("#posta-zapsat"))
    page.click("#posta-zapsat"); page.wait_for_timeout(500)
    st = page.evaluate("""(function(){var s=FData.stav(), m={};
      s.transakce.forEach(function(t){m[t.imp||'rucne']=t;});
      return {m:m, n:s.transakce.length, ucty:s.ucty, pravidla:s.pravidla};})()""")
    cr = [u for u in st["ucty"] if u["nazev"] == "Creditas"]
    kontrola("zapsano 5", st["n"] == 6, st["n"])
    kontrola("ucet Creditas zalozen", len(cr) == 1)
    kontrola("prevod mezi bankami neni vydaj", st["m"]["mail:rb-3"]["typ"] == "prevod" and st["m"]["mail:rb-3"]["ucetDo"] == cr[0]["id"])
    kontrola("zustatek Creditas 47 000", page.evaluate("id => FData.zustatekUctu(id)", cr[0]["id"]) == 47000)
    kontrola("oprava kategorie ulozena", st["m"]["mail:rb-4"]["kat"] == "k-sport")
    s9 = page.evaluate("FData.srovnaniKategorii(2026, 8)")
    kat = {k["kat"]: round(k["ted"], 2) for k in s9["kategorie"]}
    kontrola("Alza rozdelena do kategorii", kat.get("k-elektronika") == 1990 and kat.get("k-domacnost") == 401, kat)

    # ---------- podruhe totez ----------
    otevri(odkaz(DAVKA))
    kontrola("podruhe se nic nezdvoji", "Zapsat" not in txt("#posta-zapsat") or "možná už" in txt("#posta-telo").lower(), txt("#posta-zapsat"))
    kontrola("podruhe je tlacitko vypnute", page.is_disabled("#posta-zapsat"))
    page.click("#posta-zavrit"); page.wait_for_timeout(200)

    # ---------- zpet ----------
    otevri(odkaz({"v": 1, "p": [{"id": "x-1", "d": "2026-09-14", "c": -77, "n": "Zkouška", "k": "k-jine", "u": "rb"}]}))
    page.click("#posta-zapsat"); page.wait_for_timeout(400)
    kontrola("pamatuje si ucet banky", page.evaluate("FData.stav().transakce.filter(function(t){return t.imp==='mail:x-1'})[0].ucet") == "u-karta")
    page.click(".hlaska-zpet"); page.wait_for_timeout(300)
    kontrola("zpet vrati", pocet() == 6, pocet())

    # ---------- spatne odkazy ----------
    for popis, h in (("uriznuty", odkaz(DAVKA)[:60]), ("nesmysl", "#davka=j.e30"), ("bomba", None)):
        if h is None:
            c = zlib.compressobj(9, zlib.DEFLATED, -15)
            h = "#davka=z." + base64.urlsafe_b64encode(c.compress(b"a" * 30000000) + c.flush()).decode().rstrip("=")
        otevri(h)
        kontrola("odkaz %s slusne odmitnut" % popis, page.is_hidden("#prekryv-posta") and "nenačetly" in page.inner_text("body"))
        page.evaluate("document.querySelector('#dialog-ano, #d-ano') && document.querySelector('#dialog-ano, #d-ano').click()")
        page.reload(); page.wait_for_timeout(500)
    kontrola("data netknuta", pocet() == 6)

    # ---------- nastroj, ktery odkaz vyrabi ----------
    with tempfile.TemporaryDirectory() as td:
        f = os.path.join(td, "p.json")
        dobra = dict(DAVKA, p=[x for x in DAVKA["p"] if x["id"] not in ("rb-4", "rb-6")])
        json.dump(dobra, open(f, "w"))
        r = subprocess.run(["node", os.path.join(ROOT, "nastroje", "davka.mjs"), f], capture_output=True, text=True)
        kontrola("nastroj vyrobi odkaz", r.returncode == 0 and "#davka=z." in r.stdout, r.stderr)
        otevri("#" + r.stdout.strip().split("#")[1])
        kontrola("odkaz z nastroje jde otevrit", page.is_visible("#prekryv-posta"))
        page.click("#posta-zavrit"); page.wait_for_timeout(200)
        json.dump(DAVKA, open(f, "w"))
        r = subprocess.run(["node", os.path.join(ROOT, "nastroje", "davka.mjs"), f], capture_output=True, text=True)
        kontrola("nastroj odmitne vadne platby", r.returncode == 1)

    # ---------- grafy: proti nezavislemu vypoctu ----------
    data = []
    for r, m in [(y, mm) for y in (2025, 2026) for mm in range(1, 13) if (y, mm) <= (2026, 9)]:
        for d in range(1, 29):
            if (r, m) == (2026, 9) and d > 20:
                continue
            data.append({"id": "g%d-%d-%d" % (r, m, d), "datum": "%d-%02d-%02d" % (r, m, d), "typ": "vydaj",
                         "castka": (d * 37 + m * 53 + (r - 2024) * 90) % 700 + 50,
                         "kat": ["k-potraviny", "k-restaurace", "k-doprava", "k-zabava", "k-cestovani"][(d + m) % 5],
                         "ucet": "u-karta", "ucetDo": None, "pozn": "x"})
        data.append({"id": "p%d-%d" % (r, m), "datum": "%d-%02d-10" % (r, m), "typ": "prijem", "castka": 30000,
                     "kat": "p-vyplata", "ucet": "u-karta", "ucetDo": None, "pozn": "výplata"})
    page.evaluate("d => { FData.stav().transakce = d; FData.ulozHned(); }", data)
    page.reload(); page.wait_for_timeout(600)

    def soucet(f):
        return sum(x["castka"] for x in data if x["typ"] == "vydaj" and f(x["datum"]))
    m3 = page.evaluate("FData.mesiceSPrumerem(2026, 8, 12, 3, '')")
    kontrola("prumer srpna = cerven az srpen", abs(m3[10]["prumer"] - soucet(lambda d: "2026-06" <= d[:7] <= "2026-08") / 3) < .01)
    kontrola("rozbehnute zari v prumeru neni", abs(m3[11]["prumer"] - soucet(lambda d: "2026-07" <= d[:7] <= "2026-08") / 2) < .01)
    l = page.evaluate("FData.srovnaniLet(2026)")
    kontrola("letos", l["ted"] == soucet(lambda d: d[:4] == "2026"))
    kontrola("loni jen do stejneho dne", l["loni"] == soucet(lambda d: "2025-01-01" <= d <= "2025-09-20"))
    kontrola("prumerny mesic z celych mesicu", abs(l["prumer"] - soucet(lambda d: "2026-01" <= d[:7] <= "2026-08") / 8) < .01)
    sk = page.evaluate("FData.srovnaniKategorii(2026, 8)")
    kontrola("prumer do stejneho dne", abs(sk["soucet"]["prumer"] - soucet(lambda d: "2026-06" <= d[:7] <= "2026-08" and d[8:] <= "20") / 3) < .01)
    kontrola("odhad", abs(page.evaluate("FData.odhadMesice(2026, 8)") - soucet(lambda d: d[:7] == "2026-09")
             - soucet(lambda d: "2026-06" <= d[:7] <= "2026-08" and d[8:] > "20") / 3) < .01)
    kt = page.evaluate("FData.klouzavyTyden(2026, 8)")
    kontrola("7denni prumer i pres prelom mesice", len(kt) == 20 and
             abs(kt[2] - soucet(lambda d: "2026-08-28" <= d <= "2026-09-03") / 7) < .01)

    page.click("[data-jdi='grafy']"); page.wait_for_timeout(500)
    def preteka():
        return page.evaluate("document.documentElement.scrollWidth - innerWidth")
    kontrola("grafy mesic nepretekaji", preteka() <= 0, preteka())
    kontrola("dvanact sloupcu a cara", len(page.query_selector_all("#graf-klouzavy .sl")) == 12 and
             page.query_selector("#graf-klouzavy .cara-nad path") is not None)
    konec = page.evaluate("""document.querySelector('#graf-kumulativne .cara-ted').getAttribute('d').split('L').pop().split(' ')[0]""")
    kontrola("narustajici cara konci dneskem", abs(float(konec) - 300 * 19 / 30) < 1, konec)
    if SNIMKY: page.screenshot(path=os.path.join(SNIMKY, "mesic.png"), full_page=True)
    page.click("[data-mk='9']"); kontrola("klepnuti cte cervenec", "Červenec 2026" in txt("#klouzavy-cteni"), txt("#klouzavy-cteni"))
    page.click("[data-okno='12']"); kontrola("okno 12", "12 měs." in txt("#graf-klouzavy"))
    page.select_option("#grafy-kat", "k-doprava")
    kontrola("jen jedna kategorie", page.evaluate("FData.mesiceSPrumerem(2026,8,12,12,'k-doprava')[9].vydaje") < m3[9]["vydaje"])
    page.click("[data-proti='minule']"); kontrola("proti minulemu mesici", "minulý měsíc" in txt("#srovnani-popis"))
    page.click("[data-grafy='rok']"); page.wait_for_timeout(300)
    kontrola("rok v hlavicce", "Rok 2026" in txt("#mesic-nazev"), txt("#mesic-nazev"))
    kontrola("grafy rok nepretekaji", preteka() <= 0, preteka())
    if SNIMKY: page.screenshot(path=os.path.join(SNIMKY, "rok.png"), full_page=True)
    page.click("#mesic-vpred"); kontrola("do budoucna to nejde", "2026" in txt("#mesic-nazev"))
    page.click("#mesic-zpet"); page.wait_for_timeout(200)
    kontrola("zpet o rok", "Rok 2025" in txt("#mesic-nazev") and "není s čím" in txt("#rok-popis"), txt("#rok-popis"))
    page.click("#mesic-vpred"); page.wait_for_timeout(200)
    page.click("#graf-rok-kat .srov"); page.wait_for_timeout(300)
    kontrola("proklik kategorie do historie", page.is_visible("#pohled-historie"))
    if SNIMKY:
        page.emulate_media(color_scheme="dark"); page.click(".nav-tl[data-jdi='prehled']")
        page.click("[data-jdi='grafy']"); page.click("[data-grafy='mesic']"); page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(SNIMKY, "tmavy.png"), full_page=True)

    # ---------- presuny mezi vlastnimi ucty ----------
    page.evaluate("""FData.stav().transakce = []; FData.stav().ucty.push({id:'u-b',nazev:'Druhý',ikona:'banka',pocatek:0,barva:2});
      [['vydaj','k-jine','u-karta','2026-09-05',5000,'a1'],['prijem','p-jine','u-b','2026-09-06',5000,'b1'],
       ['vydaj','k-restaurace','u-karta','2026-09-05',200,'a2'],['prijem','p-jine','u-b','2026-09-05',200,'b2'],
       ['vydaj','k-jine','u-karta','2026-09-07',900,'a3'],['prijem','p-jine','u-b','2026-09-07',900,'b3'],
       ['vydaj','k-jine','u-karta','2026-09-01',70,'a4'],['prijem','p-jine','u-b','2026-09-09',70,'b4']]
      .forEach(function(x){FData.pridejTransakci({typ:x[0],kat:x[1],ucet:x[2],ucetDo:null,datum:x[3],castka:x[4],imp:x[5],pozn:''})}); FData.ulozHned()""")
    page.goto("about:blank"); page.goto(ADR); page.wait_for_timeout(600)
    kontrola("nabidne dva presuny, obed a daleke datum ne", len(page.query_selector_all(".presun")) == 2)
    if SNIMKY: page.screenshot(path=os.path.join(SNIMKY, "presuny.png"))
    def sou(): return page.evaluate("(function(){var s=FData.souhrn(FData.vMesici(2026,8));return [s.vydaje,s.prijmy]})()")
    kontrola("pred slouceni", sou() == [6170, 6170], sou())
    page.click("#tl-presuny-vse"); page.wait_for_timeout(300)
    kontrola("presun neni vydaj ani prijem", sou() == [270, 270], sou())
    kontrola("zustatky sedi", page.evaluate("[FData.zustatekUctu('u-karta'),FData.zustatekUctu('u-b')]") == [-6170, 6170])
    page.click(".hlaska-zpet"); page.wait_for_timeout(300)
    kontrola("slouceni jde vratit", sou() == [6170, 6170] and len(page.query_selector_all(".presun")) == 2, sou())
    page.click("[data-presun-ne]"); page.wait_for_timeout(200)
    page.click("[data-presun-ano]"); page.wait_for_timeout(200)
    kontrola("ne a ano po jednom", page.is_hidden("#karta-presuny") and pocet() == 7)
    # rucne oznaceny presun z e-mailu, obe strany, zadna se nezapise dvakrat
    otevri(odkaz({"v": 1, "p": [{"id": "z1", "d": "2026-09-15", "c": 1234, "n": "Já", "k": "p-jine", "u": "rb"}]}))
    page.select_option("#posta-telo [data-postakat='0']", "__ucet:u-b"); page.wait_for_timeout(100)
    page.click("#posta-zapsat"); page.wait_for_timeout(300)
    t = page.evaluate("FData.stav().transakce.filter(function(t){return t.imp2==='mail:z1'})[0]")
    kontrola("prijem oznaceny jako presun", bool(t) and t["typ"] == "prevod" and t["ucet"] == "u-b" and t["ucetDo"] == "u-karta", t)
    # druha strana prijde z vypisu z banky
    csv = "Datum;Částka;Měna;Název protiúčtu\n15.09.2026;-1234,00;CZK;Já\n16.09.2026;-50,00;CZK;Lidl\n"
    page.click(".nav-tl[data-jdi='ucty']"); page.click("#pohled-ucty [data-akce='import']"); page.wait_for_timeout(300)
    page.click("[data-impucet='u-b']")
    page.set_input_files("#pole-vypis", {"name": "b.csv", "mimeType": "text/csv", "buffer": csv.encode()}); page.wait_for_timeout(700)
    kontrola("druha strana presunu uz se nenabizi", "Zapsat 1 " in txt("#import-zapsat"), txt("#import-zapsat"))
    page.click("#import-telo [data-impkat]"); page.wait_for_timeout(200)
    kontrola("presun jde vybrat i ve vypisu", "Přesun na můj účet: Běžný účet" in page.inner_text("body"))

    # ---------- se zapnutym PINem pocka odkaz na odemceni ----------
    def pin(c):
        for z in c:
            page.click("#klavesnice [data-kl='%s']" % z); page.wait_for_timeout(60)
    page.goto(ADR); page.wait_for_timeout(600)
    page.click(".nav-tl[data-jdi='nastaveni']"); page.click("#tl-zapni-zamek"); page.wait_for_timeout(300)
    for _ in range(2):
        pin("2580"); page.click("#klavesnice [data-kl='ok']") if page.query_selector("#klavesnice [data-kl='ok']") else None
        page.wait_for_timeout(500)
    page.wait_for_selector("#zamek", state="hidden", timeout=25000)
    page.goto("about:blank"); page.goto(ADR + odkaz(DAVKA)); page.wait_for_timeout(900)
    kontrola("zamcena appka platby neukaze", page.is_visible("#zamek") and page.is_hidden("#prekryv-posta"))
    pin("2580"); page.click("#klavesnice [data-kl='ok']") if page.query_selector("#klavesnice [data-kl='ok']") else None
    page.wait_for_selector("#prekryv-posta", state="visible", timeout=25000)
    kontrola("po odemceni se platby nabidnou", page.is_visible("#prekryv-posta"))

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
