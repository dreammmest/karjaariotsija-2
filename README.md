# Karjääriotsija 2.0

**Krister Leppiku projekt.** Tööriist tee- ja kõnniteeehituse materjalide (liiv, kruus, killustik, taaskasutatud materjalid) odavaima või lähima tarnija leidmiseks Eestis ja Põhja-Lätis: materjali hind + vedu mööda teid (OpenStreetMapi teedevõrk), praamid saartele, maavaravarud ja projektirežiim lõikude ja kihtidega.

Veebileht: https://dreammmest.github.io/karjaariotsija-2/  
1.0 prototüüp: https://github.com/dreammmest/karjaariotsija (haru `prototuup-1.0`), leht https://dreammmest.github.io/karjaariotsija/

## Mis on 2.0-s uut

| # | Funktsioon | Kus |
|---|---|---|
| 1 | **Mahtude järgi jaotus** – projekti kogus jagatakse karjääride vahel nii, et registri kaevandatav varu ja loa aastamäär (× tarneperiood) ei ületataks; minimaalse kuluga voo algoritm | Projekt → „Karjääri valik“ → *Mahtude järgi jaotatud* |
| 2 | **Veograafik** – ringi kestus, reise veoki kohta päevas, veokipäevad, vajalik veokite arv tähtajaks | Parima tulemuse kaart, projekti kokkuvõte |
| 3 | **CO₂ jalajälg** – veo heide kg CO₂e/t (DESNZ 2024 tegurid: veok 0,0755, RoPax-praam 0,377 kg CO₂e/t·km), väikseima heitega variant | Tulemused, projekt, Excel |
| 4 | **Tundlikkuse analüüs** – kuidas veokulu muudab odavaimat karjääri, murdepunktid ja eelis järgmise ees | „Tundlikkus“ tulemuste all |
| 5 | **Taaskasutatud materjalid** – purustatud betoon, asfaldipuru, põlevkivi aheraine | Tootegrupid ja alternatiivide tabel |
| 6 | **Andmete kvaliteedi kontroll** – vastuolud registri ja hinnakirjade vahel, vanad hinnad, ebatavalised hinnad | `build/kvaliteet.py` (GitHub Actions), lehel „Andmete kontroll“, infokaardil |
| 7 | **Hinnapäringud** – 3 odavamat tarnijat iga materjali kohta, tekst e-kirjaks ja Exceli päringuvorm | Projekt → „Koosta hinnapäringud“ |
| 8 | **Tarnitud hinna kaart** – iga koha odavaim kohalejõudmise hind valitud tootele (mitme lähtepunktiga Dijkstra) | Kaardi nupp „Hinnakaart“ |
| 9 | **Projektide salvestamine ja jagamine** – jagamislink, salvestused brauseris, JSON-fail | Projekt → „Salvestamine ja jagamine“ |

## Ülesehitus

```
karjaarid.db          andmebaas (karjäärid, taaskasutuspunktid, tooted ja hinnad, praamid, maavaravarud)
teedevork.bin.gz      OpenStreetMapi teedevõrk (veokite kiirused, praamid)
leia_karjaar.py       Python: odavaim/lähim karjäär ühele objektile (käsurida), CO₂
projekt.py            Python: projekt lõikude ja kihtidega -> kogused, karjäärid, Excel
muuda_hind.py         Python: hindade parandamine ja ajalugu
varud/                maavarade registri eksport ja import (tabel varu)
api/main.py           Python backend (FastAPI): /api/otsi, /api/projekt, /api/projekt/xlsx
web/                  veebilehe lähtefailid (index.html, css/, js/app.js, js/v2.js, data/geo.json)
build/build.py        ehitus: andmebaas + lähtefailid -> dist/site (GitHub Pages) ja üksikfailid
build/kvaliteet.py    andmete kvaliteedi kontroll
.github/workflows/    GitHub Actions: API test + andmete kontroll + ehitus + avaldamine
render.yaml           Pythoni API tasuta Render.com teenusena (valikuline)
```

## Kasutamine arvutis

```
python leia_karjaar.py                      # küsib toote, fraktsiooni ja koordinaadid
python projekt.py projekt_naidis.csv        # projekti arvutus, tulemus Excelis (pip install openpyxl)
python build/kvaliteet.py                   # andmete kvaliteedi aruanne
python build/build.py                       # ehita veebileht kausta dist/
pip install -r api/requirements.txt
uvicorn api.main:app --reload               # API: http://127.0.0.1:8000/docs
```

Andmed: Maa- ja Ruumiameti maavarade register, LVĢMC (Läti), ettevõtete avalikud hinnakirjad, praamid.ee, veeteed.com, DESNZ 2024 kasvuhoonegaaside teisendustegurid, © OpenStreetMapi kaastöötajad (ODbL).
