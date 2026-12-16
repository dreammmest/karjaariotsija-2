"""Andmete kvaliteedi kontroll (karjaarid.db).

  python build/kvaliteet.py            -> prindib kokkuvõtte, kirjutab dist/kvaliteet.json
  python build/kvaliteet.py --range    -> lõpetab veakoodiga, kui leidub raskeid vigu (GitHub Actions)

Kontrollid:
  materjal   toode ei sobi karjääri registri maavaraga (nt paekillustik liivakarjäärist)
  varu       registri järgi on toote materjali kaevandatav varu 0, aga hind on olemas
  luba       luba on lõppenud, aga karjääril on hinnaga tooteid
  vana       hinnakiri on üle 12 kuu vana; kuupäevata hindu loetakse eraldi
  hind       hind erineb oma tootegrupi tavapärasest vahemikust (Tukey 3×IQR)
  fraktsioon purustatud toote fraktsioon puudub
  asukoht    koordinaadid on Eesti ja Läti piiriala ümbrusest väljas, Läti karjäär > 50 km piirist
  topelt     sama nimega karjäärid
Rasked vead (koordinaadid puuduvad, hind ≤ 0) peatavad ehituse --range korral."""
import datetime, json, os, sqlite3, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, "karjaarid.db")
sys.path.insert(0, ROOT)
from leia_karjaar import VARU_KLASS, _vklass  # noqa: E402

MAAVARA = {  # tootegrupp -> registri maavarad, millest seda toodet saab toota
    "Täiteliiv / looduslik liiv": {"liiv", "kruus"}, "Ehitusliiv / sõelutud liiv": {"liiv", "kruus"},
    "Looduslik kruus / kruusliiv": {"kruus", "liiv"}, "Sõelutud kruus": {"kruus"}, "Purustatud kruus": {"kruus"},
    "Kruuskillustik": {"kruus"}, "Paekillustik / lubjakivi": {"lubjakivi", "dolokivi"},
    "Sõelmed": {"kruus", "lubjakivi", "dolokivi", "liiv"}}
GEN = {"liiv": "liiva", "kruus": "kruusa"}
PURUSTATUD = {"Purustatud kruus", "Kruuskillustik", "Paekillustik / lubjakivi", "Sõelmed"}


def kuud(kp, tana):
    try:
        y, m = int(kp[:4]), int(kp[5:7])
    except (TypeError, ValueError):
        return None
    return (tana.year - y) * 12 + tana.month - m


def kontrolli(db=DB):
    c = sqlite3.connect(db)
    tana = datetime.date.today()
    P, K = [], {}
    for r in c.execute("SELECT id, nimi, liik, lat, lon, luba_kuni, riik, piirist_km FROM karjaar"):
        K[r[0]] = {"id": r[0], "nimi": r[1], "liik": r[2], "lat": r[3], "lon": r[4], "kuni": r[5], "riik": r[6] or "EE", "bkm": r[7], "mat": set()}
    for kid, m in c.execute("SELECT km.karjaar_id, m.nimi FROM karjaar_materjal km JOIN materjal m ON m.id = km.materjal_id"):
        if kid in K:
            K[kid]["mat"].add(m)
    varu = {}
    try:
        for kid, kas, kj in c.execute("SELECT karjaar_id, kasutusala, kaevandatav FROM varu WHERE karjaar_id IS NOT NULL"):
            varu.setdefault(kid, {}).setdefault(_vklass(kas), 0.0)
            varu[kid][_vklass(kas)] += kj or 0
    except sqlite3.OperationalError:
        pass
    T = c.execute("SELECT id, karjaar_id, tootegrupp, toode, fraktsioon, hind_eur_t, hind_kuupaev FROM toode").fetchall()

    def lisa(tyyp, raskus, kid, tekst, toode_id=None):
        k = K.get(kid, {})
        P.append({"tyyp": tyyp, "raskus": raskus, "karjaar_id": kid, "nimi": k.get("nimi", "?"), "toode_id": toode_id, "tekst": tekst})

    # karjäärid
    nimed = {}
    for k in K.values():
        nimed.setdefault(k["nimi"], []).append(k["id"])
        if k["lat"] is None or k["lon"] is None:
            lisa("asukoht", "viga", k["id"], "koordinaadid puuduvad")
        elif not (56.9 < k["lat"] < 59.95 and 21.4 < k["lon"] < 28.4):
            lisa("asukoht", "hoiatus", k["id"], f"koordinaadid {k['lat']:.4f}, {k['lon']:.4f} on tööriista alast väljas")
        if k["riik"] == "LV" and (k["bkm"] or 0) > 50:
            lisa("asukoht", "hoiatus", k["id"], f"Läti karjäär on {k['bkm']:.0f} km kaugusel piirist (piir 50 km)")
    for n, ids in nimed.items():
        if len(ids) > 1:
            for i in ids:
                lisa("topelt", "info", i, f"sama nimega karjääre on {len(ids)} (id {', '.join(map(str, ids))})")
    # tooted
    grupihinnad = {}
    for tid, kid, g, t, fr, h, kp in T:
        k = K.get(kid)
        if not k:
            lisa("asukoht", "viga", kid, f"toode „{t}“ viitab olematule karjäärile", tid)
            continue
        if h is not None and h <= 0:
            lisa("hind", "viga", kid, f"„{t}“: hind {h} €/t ei ole positiivne", tid)
        if h is not None:
            grupihinnad.setdefault(g, []).append((h, tid, kid, t))
        taaskasut = k["liik"] == "Taaskasutuspunkt" or g.startswith(("Taaskasutatud", "Kõrvalsaadus"))
        if not taaskasut and g in MAAVARA and k["mat"] and not (k["mat"] & MAAVARA[g]) and k["liik"] != "Allmaakaevandus":
            lisa("materjal", "hoiatus", kid, f"„{t}“ ({g}), aga registri maavara on {', '.join(sorted(k['mat']))}", tid)
        kl = VARU_KLASS.get(g) or []
        if h is not None and kl and kid in varu and sum(varu[kid].get(x, 0) for x in kl) <= 0:
            lisa("varu", "hoiatus", kid, f"„{t}“ on hinnakirjas, aga registri järgi on kaevandatav {'/'.join(GEN.get(x, x) for x in kl)}varu 0 (müük võib tulla laost)", tid)
        if h is not None and k["kuni"] and k["kuni"] < tana.isoformat():
            lisa("luba", "hoiatus", kid, f"luba lõppes {k['kuni']}, aga „{t}“ on hinnaga", tid)
        if h is not None:
            v = kuud(kp, tana) if kp else None
            if v is not None and v >= 12:
                lisa("vana", "info", kid, f"„{t}“: hinnakiri {kp} on {v} kuud vana", tid)
        if g in PURUSTATUD and not fr and h is not None:
            lisa("fraktsioon", "info", kid, f"„{t}“: fraktsioon puudub", tid)
    for g, L in grupihinnad.items():
        if len(L) < 8:
            continue
        hs = sorted(x[0] for x in L)
        q1, q3 = hs[len(hs) // 4], hs[(3 * len(hs)) // 4]
        iqr = q3 - q1
        lo, hi = q1 - 3 * iqr, q3 + 3 * iqr
        for h, tid, kid, t in L:
            if h < lo or h > hi:
                lisa("hind", "hoiatus", kid, f"„{t}“: {h:.2f} €/t on grupi „{g}“ tavapärasest vahemikust ({max(lo, 0):.2f}–{hi:.2f} €/t) väljas", tid)
    kuupaevata = sum(1 for x in T if x[5] is not None and not x[6])
    kokku = {}
    for p in P:
        kokku[p["tyyp"]] = kokku.get(p["tyyp"], 0) + 1
    return {"seis": tana.isoformat(), "tooteid": len(T), "karjaare": len(K), "kuupaevata_hindu": kuupaevata,
            "kokku": kokku, "vigu": sum(1 for p in P if p["raskus"] == "viga"), "probleemid": P}


if __name__ == "__main__":
    r = kontrolli()
    os.makedirs(os.path.join(ROOT, "dist"), exist_ok=True)
    with open(os.path.join(ROOT, "dist", "kvaliteet.json"), "w", encoding="utf-8") as f:
        json.dump(r, f, ensure_ascii=False, indent=1)
    print(f"Andmete kvaliteet {r['seis']}: {r['karjaare']} karjääri, {r['tooteid']} toodet, kuupäevata hindu {r['kuupaevata_hindu']}")
    for k, v in sorted(r["kokku"].items(), key=lambda x: -x[1]):
        print(f"  {k:<11} {v}")
    for p in [p for p in r["probleemid"] if p["raskus"] != "info"][:15]:
        print(f"  [{p['raskus']}] {p['nimi']}: {p['tekst']}")
    if "--range" in sys.argv and r["vigu"]:
        print(f"RASKEID VIGU: {r['vigu']}")
        sys.exit(1)
