# -*- coding: utf-8 -*-
"""
Shrnutí, výhled, hlídač, záloha, štítky a dluhy.

Spuštění:  python test-prehledy.py
Na konci vypíše POTIZE: 0, když je všechno v pořádku.
"""
import sys, io, os, json, base64, zlib, subprocess, tempfile, http.server, socketserver, threading, functools
from playwright.sync_api import sync_playwright
import test_hodiny

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8781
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
    # cerven az zari; dnes je 20. 9. 2026
    ev("""(function(){
      var i=0; function t(d,c,typ,kat,p){ FData.pridejTransakci({id:'x'+(++i),datum:d,castka:c,typ:typ,kat:kat,ucet:'u-karta',ucetDo:null,pozn:p,imp:'i'+i,klic:FObchody.klic({nazev:p})}); }
      ['06','07','08'].forEach(function(m){
        t('2026-'+m+'-25',40000,'prijem','p-vyplata','Firma');
        t('2026-'+m+'-22',12000,'vydaj','k-bydleni','Nájem Novák');
        t('2026-'+m+'-05',m==='08'?259:199,'vydaj','k-zabava','Netflix');
        t('2026-'+m+'-11',300,'vydaj','k-restaurace','Hospoda U Lípy'); t('2026-'+m+'-18',m==='08'?2300:320,'vydaj','k-restaurace','Hospoda U Lípy');
      });
      t('2026-09-05',299,'vydaj','k-zabava','Netflix');
      t('2026-09-08',1290,'vydaj','k-elektronika','Alza'); t('2026-09-09',1290,'vydaj','k-elektronika','Alza');
      t('2026-09-12',1900,'vydaj','k-restaurace','Hospoda U Lípy');
      t('2026-08-10',500,'vydaj','k-sport','Fitko <b>X</b>'); t('2026-09-10',500,'vydaj','k-sport','Fitko <b>X</b>');
      FData.ulozHned(); })()""")
    page.reload(); page.wait_for_timeout(600)

    # ---------- kratsi prehled ----------
    kontrola("volitelne karty jsou vypnute", page.is_hidden("#karta-obchody") and page.is_hidden("#karta-dnesek") and page.is_hidden("#karta-predplatne"))
    snimek("prehled5.png")
    page.click("#tl-karty"); page.wait_for_timeout(200)
    page.click("text=Kde nejvíc utrácíte >> visible=true"); page.click(".karta-volba:has-text('Co ještě přijde')"); ano()
    kontrola("karta zapnuta a jina vypnuta", page.is_visible("#karta-obchody") and page.is_hidden("#karta-vyhled"))
    page.reload(); page.wait_for_timeout(500)
    kontrola("volba prezije restart", page.is_visible("#karta-obchody") and page.is_hidden("#karta-vyhled"))
    ev("FData.stav().nastaveni.karty = {}, FData.ulozHned()"); page.reload(); page.wait_for_timeout(500)

    # ---------- vyhled: vyplata 25., najem 22. ----------
    t = txt("#karta-vyhled")
    zust = ev("FData.zustatekUctu('u-karta')")
    v = ev("FRozbory.vyhled()")
    kontrola("vyplata 25. 9.", v["vyplata"] == "2026-09-25" and "Do výplaty" in t, v)
    kontrola("ceka se jen najem", [p["nazev"] for p in v["platby"]] == ["Nájem Novák"] and v["zbude"] == zust - 12000, v)
    kontrola("dni a na den", v["dni"] == 5 and "na den" in t, t)

    # ---------- hlidac ----------
    ids = [x["druh"] for x in ev("FRozbory.hlidac()")]
    t = txt("#hlidac-obsah")
    kontrola("dvakrat strzena Alza", "Alza: 1 290 Kč odešlo dvakrát (8. 9. a 9. 9.)" in t, t)
    kontrola("hospoda nezvykle draha", ids.count("moc") == 2 and "1 900 Kč" in t, [ids, t])
    kontrola("Netflix zdrazil o 40", "zdražil o 40 Kč na 299 Kč" in ev("FPrehledy && document.querySelector('#hlidac-obsah').innerText.replace(/\\u00a0|\\u202f/g,' ')") or "zdrazeni" in ids, ids)
    kontrola("nove fitko", "nova" in ids, ids)
    kontrola("najem nehlasi", not any("Nájem" in x for x in [t]))
    n = len(ids)
    page.click("[data-skryj^='dvakrat']"); page.wait_for_timeout(200)
    kontrola("skryte zustane skryte", len(ev("FRozbory.hlidac()")) == n - 1 and "Alza" not in txt("#hlidac-obsah"))
    kontrola("nazev jako text", page.query_selector("#hlidac-obsah b b") is None)
    page.click("#hlidac-obsah [data-transakce]"); page.wait_for_timeout(300)
    kontrola("klepnuti otevre platbu", page.is_visible("#prekryv-zaznam"))
    page.click("#zaznam-zrusit"); page.wait_for_timeout(200)

    # ---------- zaloha ----------
    kontrola("cerstva appka o zalohu nezada", page.is_hidden("#karta-zaloha"))
    ev("FData.stav().nastaveni.vytvoreno='2026-06-01', FData.ulozHned()"); page.reload(); page.wait_for_timeout(500)
    kontrola("po mesici pripomene zalohu", page.is_visible("#karta-zaloha") and "žádnou zálohu" in txt("#zaloha-text"))
    page.click("#tl-zaloha-pozdeji"); page.wait_for_timeout(200)
    kontrola("odlozeni o tyden", page.is_hidden("#karta-zaloha") and ev("FData.stav().nastaveni.zalohaOdlozena") == "2026-09-27")
    jdi("nastaveni")
    ev("navigator.canShare = null")
    with page.expect_download() as dl: page.click("#tl-zaloha")
    z = json.load(open(dl.value.path(), encoding="utf-8"))
    kontrola("bez sdileni se stahne", len(z["transakce"]) == ev("FData.stav().transakce.length") and ev("FData.stav().nastaveni.posledniZaloha") == "2026-09-20")
    ev("""FData.stav().nastaveni.posledniZaloha = '2026-01-01'; navigator.canShare = function(){return true};
          navigator.share = function(x){ window.sdileno = x.files[0].name; return Promise.reject(Object.assign(new Error(), {name:'AbortError'})); }; 0""")
    page.click("#tl-zaloha"); page.wait_for_timeout(300)
    kontrola("zavrene sdileni neni zaloha", "moje-finance-2026-09-20" in ev("window.sdileno") and ev("FData.stav().nastaveni.posledniZaloha") == "2026-01-01")
    ev("navigator.share = function(){ return Promise.resolve(); }; 0"); page.click("#tl-zaloha"); page.wait_for_timeout(300)
    kontrola("sdilena zaloha se zapocte", ev("FData.stav().nastaveni.posledniZaloha") == "2026-09-20")

    # ---------- stitky ----------
    jdi("historie")
    page.fill("#hledani", "hospoda"); page.wait_for_timeout(200)
    page.click("[data-rozsah='vse']"); page.wait_for_timeout(200)
    kontrola("pismena misto loga", "HU" in txt("#seznam-transakci"), txt("#seznam-transakci")[:80])
    page.click("#tl-oznac"); page.wait_for_timeout(200)
    page.fill("#d-stitek", "Výlet"); page.fill("#d-od", "2026-08-01"); ano()
    st = ev("FRozbory.stitky()")
    kontrola("oznaceno jen v rozmezi", st[0]["pocet"] == 3 and st[0]["vydaje"] == 4500, st)
    page.click(".hlaska-zpet"); page.wait_for_timeout(200)
    kontrola("oznaceni jde vratit", ev("FRozbory.stitky().length") == 0)
    page.click("#seznam-transakci .polozka"); page.wait_for_timeout(300)
    page.fill("#pole-stitek", "Oslava"); page.fill("#pole-dluzi-kdo", "Petr"); page.fill("#pole-dluzi-kolik", "5000")
    page.click("#zaznam-ulozit"); page.wait_for_timeout(200)
    kontrola("vic nez cela castka neprojde", page.is_visible("#prekryv-zaznam"))
    page.fill("#pole-dluzi-kolik", ""); page.click("#zaznam-ulozit"); page.wait_for_timeout(300)
    kontrola("bez castky je to pulka", ev("FRozbory.dluhy()[0].soucet") == 950)
    page.fill("#hledani", ""); jdi("prehled"); page.click("[data-jdi='grafy']"); page.wait_for_timeout(300)

    # ---------- v kostce ----------
    page.click("#mesic-zpet"); page.wait_for_timeout(300)
    t = txt("#graf-shrnuti")
    # srpen: 12000+259+300+2300+500=15359, cerven a cervenec po 12819
    kontrola("srpen v kostce", "15 359 Kč" in t and "o 2 540 Kč víc než obvykle" in t and "24 641 Kč" in t and "Jídlo venku (+1 980 Kč)" in t, t)
    page.click("[data-grafy='rok']"); page.wait_for_timeout(300)
    kontrola("stitky v rocnich grafech", "Oslava" in txt("#graf-stitky"))
    page.click("[data-stitek='Oslava']"); page.wait_for_timeout(300)
    kontrola("stitek filtruje historii", len(page.query_selector_all("#seznam-transakci .polozka")) == 1)
    page.click("[data-zrus='stitek']"); page.wait_for_timeout(200)
    kontrola("stitek jde zrusit", len(page.query_selector_all("#seznam-transakci .polozka")) > 1)

    # ---------- dluhy ----------
    jdi("ucty"); page.click("[data-majetek='plany']"); page.wait_for_timeout(200)
    page.click("[data-novy-dluh]"); page.wait_for_timeout(200)
    page.fill("#d-kdo", "petr"); page.select_option("#d-smer", "-1"); page.fill("#d-kolik", "150"); ano()
    t = txt("#majetek-plany")
    kontrola("dluhy jednoho cloveka se sectou", "Petr" in t and "800 Kč" in t and "má vrátit vám" in t, t)
    snimek("dluhy.png")
    page.click("[data-dluh]"); page.wait_for_timeout(200); ano()
    kontrola("vyrovnano", ev("FRozbory.dluhy().length") == 0)
    page.click(".hlaska-zpet"); page.wait_for_timeout(200)
    page.reload(); page.wait_for_timeout(500)
    kontrola("dluhy preziji restart i zalohu", ev("(FData.nactiZalohu(FData.doJson()), FRozbory.dluhy()[0].soucet)") == 800)
    kontrola("nic nepreteka", ev("document.documentElement.scrollWidth - innerWidth") <= 0)

    b.close()
    # ---------- zacatek mesice: shrnuti toho minuleho ----------
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="cs-CZ")
    test_hodiny.nastav(ctx, "2026-10-01")
    page = ctx.new_page(); page.on("pageerror", lambda e: chyby.append("pageerror: " + str(e)))
    page.goto(ADR); page.wait_for_timeout(400)
    ev("FData.pridejTransakci({datum:'2026-09-10',castka:900,typ:'vydaj',kat:'k-jine',ucet:'u-karta',ucetDo:null,pozn:''}), FData.ulozHned()")
    page.reload(); page.wait_for_timeout(500)
    kontrola("zari v kostce", "Září v kostce" in txt("#karta-shrnuti") and "900 Kč" in txt("#karta-shrnuti"))
    page.click("#tl-shrnuti-pryc"); page.reload(); page.wait_for_timeout(400)
    kontrola("skryte shrnuti se nevrati", page.is_hidden("#karta-shrnuti"))
    b.close()

    # ---------- zamek: nabidka, slaby PIN, pokusy, zapomenuty PIN ----------
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="cs-CZ")
    page = ctx.new_page(); page.on("pageerror", lambda e: chyby.append("pageerror: " + str(e)))
    page.goto(ADR); page.wait_for_timeout(400)
    def pin(c, ok=False):
        for z in c: page.click("#klavesnice [data-kl='%s']" % z)
        if ok: page.click("#klavesnice [data-kl='ok']")
        page.wait_for_timeout(250)
    kontrola("nikde neni vypis z banky", "ýpis" not in ev("document.body.textContent") and page.query_selector("[data-akce='import']") is None)
    kontrola("prehled nabizi zamek", page.is_visible("#karta-zamek"))
    page.click("#karta-start [data-akce='pridat']"); page.wait_for_timeout(200)
    kontrola("uvodni karta otevre zapis", page.is_visible("#prekryv-zaznam")); page.click("#zaznam-zrusit")
    with page.expect_file_chooser(): page.click("#karta-start [data-akce='zaloha']")
    ev("FData.pridejTransakci({datum:FData.dnesISO(),castka:900,typ:'vydaj',kat:'k-jine',ucet:'u-karta',ucetDo:null,pozn:'Tajne'}), FData.ulozHned()")
    page.click("#tl-zamek-ano"); page.wait_for_timeout(200)
    page.click("#zamek-zrusit"); page.wait_for_timeout(200)
    kontrola("nastaveni PINu jde zrusit", page.is_visible("#pohled-prehled") and not ev("FZamek.jeZapnut()"))
    page.click("#tl-zamek-ano"); page.wait_for_timeout(200)
    for slaby in ("1234", "0000", "1212", "9876"):
        pin(slaby, True)
        kontrola("slaby PIN %s odmitnut" % slaby, "uhodnout" in txt("#zamek-chyba") and "Zvolte" in txt("#zamek-popis"))
    pin("2580", True); pin("2580", True)
    page.wait_for_selector("#zamek", state="hidden", timeout=20000); page.wait_for_timeout(300)
    kontrola("po zapnuti nabidka zmizi", page.is_hidden("#karta-zamek"))
    kontrola("v telefonu nic citelneho", "Tajne" not in ev("JSON.stringify(localStorage)"))
    ev("Object.defineProperty(document,'hidden',{value:true,configurable:true}), document.dispatchEvent(new Event('visibilitychange'))")
    kontrola("na pozadi jsou castky zakryte", ev("document.body.classList.contains('soukromi')"))
    ev("Object.defineProperty(document,'hidden',{value:false,configurable:true}), document.dispatchEvent(new Event('visibilitychange'))")
    kontrola("po navratu odkryto", not ev("document.body.classList.contains('soukromi')"))
    page.reload(); page.wait_for_timeout(400)
    for i in range(5):
        pin("1111"); page.wait_for_function("document.querySelectorAll('.tecka-pin.plna').length===0 && /Zadejte/.test(document.getElementById('zamek-popis').textContent)", timeout=15000)
    page.reload(); page.wait_for_timeout(400); pin("2")
    kontrola("cekani po 5 pokusech prezije restart", "Počkejte" in txt("#zamek-chyba"), txt("#zamek-chyba"))
    ev("localStorage.setItem('moje-finance-pokusy', JSON.stringify({n:5,kdy:0}))"); page.reload(); page.wait_for_timeout(400)
    pin("2580"); page.wait_for_selector("#zamek", state="hidden", timeout=20000)
    kontrola("spravny PIN pokusy vynuluje", ev("localStorage.getItem('moje-finance-pokusy')") is None)
    page.reload(); page.wait_for_timeout(400)
    page.click("#zamek-zapomenuty"); page.click("#zamek-smazat"); page.wait_for_timeout(200)
    kontrola("smazani chce potvrdit", "Opravdu" in txt("#zamek-smazat") and ev("!!localStorage.getItem('moje-finance-trezor-v1')"))
    snimek("zamek.png")
    page.click("#zamek-smazat"); page.wait_for_timeout(1200)
    kontrola("po smazani cista appka", page.is_visible("#karta-start") and page.is_hidden("#zamek"))

    # ---------- Face ID (virtualni snimac) ----------
    b2 = p.chromium.launch()
    c2 = b2.new_context(viewport={"width": 393, "height": 852}, screen={"width": 393, "height": 852}, locale="cs-CZ",
                        user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1")
    stara, page = page, c2.new_page(); page.on("pageerror", lambda e: chyby.append("pageerror: " + str(e)))
    cdp = c2.new_cdp_session(page); cdp.send("WebAuthn.enable")
    cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "ctap2Version": "ctap2_1", "transport": "internal",
             "hasResidentKey": True, "hasUserVerification": True, "hasPrf": True, "isUserVerified": True, "automaticPresenceSimulation": True}})
    page.goto(ADR.replace("127.0.0.1", "localhost")); page.wait_for_timeout(500)
    kontrola("na iPhonu se mluvi o Face ID", "PIN a Face ID" in txt("#karta-zamek"), txt("#karta-zamek"))
    snimek("iphone.png")
    page.click("#tl-zamek-ano"); page.wait_for_timeout(200); pin("2580", True); pin("2580", True)
    page.wait_for_selector("#prekryv-dialog", state="visible", timeout=20000)
    kontrola("po PINu nabidne Face ID", "Odemykat přes Face ID?" in page.inner_text("#prekryv-dialog"))
    # iPhone umi druhe overeni bez klepnuti odmitnout a klic pri zalozeni nevratit
    ev("""(function(){var c=navigator.credentials, vytvor=c.create.bind(c), ziskej=c.get.bind(c), n=0;
      c.create=function(o){ o.publicKey.extensions={prf:{}}; return vytvor(o); };
      c.get=function(o){ return n++ ? ziskej(o) : Promise.reject(new DOMException('gesto','NotAllowedError')); };})()""")
    page.click("#dialog-ano"); page.wait_for_timeout(900)
    kontrola("odmitnute overeni jde dokoncit klepnutim", "Ještě jednou" in page.inner_text("#prekryv-dialog"), page.inner_text("#prekryv-dialog"))
    page.click("#dialog-ano"); page.wait_for_timeout(1200)
    for o in ("prehled", "historie", "ucty", "nastaveni"):
        jdi(o)
        kontrola("horni pruh drzi: " + o, ev("(function(){var e=document.elementsFromPoint(innerWidth/2,4)[0],r=e.getBoundingClientRect(),c=getComputedStyle(e);return c.position==='fixed'&&r.width>=innerWidth&&r.height>10&&c.backgroundColor==='rgb(14, 59, 44)'})()"))
    kontrola("Face ID zapnute", ev("FZamek.maBiometriku()"))
    page.click(".nav-tl[data-jdi='nastaveni']"); page.wait_for_timeout(200)
    kontrola("Face ID je v nastaveni", "Face ID" in txt("#stav-zamku"))
    page.reload(); page.wait_for_timeout(1800)
    kontrola("po startu odemkne Face ID samo", page.is_hidden("#zamek") and not ev("FZamek.jeZamceno()"))
    # samo se to nepovede -> zbyva tlacitko i PIN
    ev("(function(){var c=navigator.credentials,z=c.get.bind(c),n=0;c.get=function(o){return n++?z(o):Promise.reject(new DOMException('x','NotAllowedError'));}; FZamek.zamkni();})()"); page.wait_for_timeout(900)
    kontrola("tlacitko Face ID na zamku", page.is_visible("#zamek-bio") and "Odemknout přes Face ID" in txt("#zamek-bio"))
    snimek("faceid.png")
    page.click("#zamek-bio"); page.wait_for_selector("#zamek", state="hidden", timeout=8000)
    kontrola("tlacitko odemklo", not ev("FZamek.jeZamceno()"))
    b2.close(); page = stara

    # ---------- obchody a pravidelne platby na Prehledu ----------
    ev("""(function(){var d=new Date();[2,1,0].forEach(function(n){var x=new Date(d.getFullYear(),d.getMonth()-n,1,12);
      FData.pridejTransakci({datum:FData.naISO(x),castka:299,typ:'vydaj',kat:'k-zabava',ucet:'u-karta',ucetDo:null,pozn:'HBO MAX',klic:'hbo max'});
      for(var i=0;i<4;i++) FData.pridejTransakci({datum:FData.naISO(x),castka:200+i*37,typ:'vydaj',kat:'k-potraviny',ucet:'u-karta',ucetDo:null,pozn:'LIDL PRAHA 4'});});
      FData.pridejTransakci({datum:FData.dnesISO(),castka:150,typ:'vydaj',kat:'k-potraviny',ucet:'u-karta',ucetDo:null,pozn:'ALBERT'});
      FData.stav().nastaveni.karty={'karta-obchody':true,'karta-predplatne':true}; FData.ulozHned()})()""")
    page.reload(); page.wait_for_timeout(500)
    kontrola("pravidelne platby poznany", "Hbo Max" in txt("#seznam-predplatneho") and "Lidl" not in txt("#seznam-predplatneho"), txt("#seznam-predplatneho"))
    page.click("#seznam-obchodu .obchod-radek"); page.wait_for_timeout(300)
    kontrola("proklik z obchodu do historie", page.is_visible("#pohled-historie") and page.input_value("#hledani") != "")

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
