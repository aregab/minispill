# Minispill med highscore

En enkel nettside med elleve julespill som kjører rett i nettleseren:

| Spill | Type | Highscore |
|---|---|---|
| **Dam i hytta** | dam i 3D mot smånissen (lett), snømannen (middels) eller nissemor (vanskelig) | egen tenketid ved seier, egen liste per nivå |
| **Utfor i Bormio** | realistisk utforrenn i 3D i en løype etter modell av Stelvio | tid |
| **Pepperkakerace** | bilspill i 3D: to runder gjennom godteriland mot tre motstandere | tid |
| **Nissens sledetur** | flytur i 3D: styr sleden, slipp pakker i pipene som lyser, og unngå hindringer | poeng |
| **Pakketårnet** | stabling i 3D: slipp pakker fra en ballong og bygg så høyt du klarer | høyde |
| **Juleordet** | gjett et norsk juleord på fem bokstaver (grønn = riktig plass, gul = med i ordet) | poeng, flest ord på rad |
| **Pepperkakeregn** | fang godbiter som ramler ned fra taket, unngå kullbiter | poeng |
| **Pipeslipp** | fly over hustakene og slipp gaver ned pipa | poeng |
| **Sledeslangen** | slangespill med reinsdyr og gaver | poeng |
| **Gavestabelen** | slå sammen like gaver (2048-prinsippet) | poeng |
| **Nissesveiperen** | finn trygge ruter uten å treffe kullbiter (minesveiper-prinsippet) | tid, egen liste for lett, middels og vanskelig |

Siden er ren HTML, CSS og JavaScript. Den trenger ingen byggesteg og ingen egen server, så den kan legges ut gratis hos Cloudflare Pages, Netlify eller Vercel.

## Slik prøver du siden på din egen maskin

Den enkleste måten er å dobbeltklikke på `index.html`. Alt virker da, bortsett fra at highscore bare lagres i nettleseren.

## Filene

```
index.html            forsiden
personvern.html       personvernerklæring (mal, må fylles ut)
spill/                én side per spill
css/style.css         utseende og farger per tema
js/config.js          ← innstillingene du selv endrer (Supabase, reklame, tema)
js/themes.js          tekster, navn og symboler for jul og påske
js/core.js            felles kode: highscore, navnedialog, reklameplasser
js/spill/*.js         selve spillene
js/spill/dam/*.js     reglene, motstanderne, stua og lyden i Dam i hytta
js/spill/utfor/*.js   løypa, løperen og fjellet i Utfor i Bormio
js/spill/race/*.js    banen, bilene, landskapet og lyden i Pepperkakerace
js/spill/slede/*.js   byen, sleden og lyden i Nissens sledetur
js/spill/tarn/*.js    fysikken, pakkene, julebyen og lyden i Pakketårnet
js/vendor/            three.js (3D-grafikk) og cannon-es (fysikk), begge med MIT-lisens
img/                  bilde til spillflisen på forsiden
supabase/oppsett.sql  oppsett av highscore-databasen
```

---

## Det du må gjøre selv

### 1. Legg siden på nett (ca. 10 minutter, gratis)

Jeg anbefaler **Cloudflare Pages**, fordi gratisversjonen ikke har tak på trafikk.

1. Lag en gratis konto på [dash.cloudflare.com](https://dash.cloudflare.com/sign-up).
2. Gå til **Workers & Pages** → **Create** → velg **Pages** → **Import an existing Git repository**.
3. Koble til GitHub og velg repoet `minispill`.
4. Velg grenen `main`. Under byggeinnstillinger: **Framework preset: None**, la **Build command** stå tom, og sett **Build output directory** til `/`.
5. Trykk **Save and Deploy**. Etter et minutt får du en adresse som `minispill.pages.dev`.

Hver gang noe endres på `main` i GitHub, oppdateres siden automatisk. Netlify og Vercel fungerer på samme måte: importer repoet, ingen byggekommando, publiser rotmappen.

### 2. Felles highscore-liste med Supabase (ca. 10 minutter, gratis)

Uten dette lagres highscore bare i nettleseren til hver enkelt spiller.

1. Lag en gratis konto på [supabase.com](https://supabase.com) og trykk **New project**. Velg region **Europe (Frankfurt eller Stockholm)**, siden spillerne er i Norge.
2. Åpne **SQL Editor** → **New query**, lim inn alt fra `supabase/oppsett.sql` og trykk **Run**.
3. Gå til **Project Settings** → **API Keys** (eller **API**). Kopier **Project URL** og den offentlige nøkkelen (**publishable** eller **anon**).
4. Lim dem inn i `js/config.js`:
   ```js
   supabase: {
     url: "https://dittprosjekt.supabase.co",
     anonKey: "sb_publishable_...",
   },
   ```
5. Lagre filen i GitHub (du kan redigere den direkte på github.com). Siden oppdateres av seg selv.

Den offentlige nøkkelen er laget for å ligge i nettsider, så den er trygg å dele. **Bruk aldri nøkkelen som heter `service_role` eller `secret`** i nettsiden.

**Om juks:** Fordi spillene kjører i nettleseren, kan en teknisk flink person sende inn falske resultater. Databasen stopper de verste tilfellene, som umulige poengsummer og lange navn. Uønskede resultater sletter du i Supabase under **Table Editor** → `scores`. En sterkere sperre kan legges til senere hvis siden blir populær.

### 3. Eget domene (valgfritt, ca. 100–200 kr i året)

Kjøp et domene, for eksempel hos Domeneshop. I Cloudflare Pages velger du prosjektet → **Custom domains** → **Set up a custom domain** og følger stegene. Du trenger eget domene for å få AdSense.

### 4. Reklame med Google AdSense (senere)

1. Fyll ut `personvern.html` med navn, e-post og dato.
2. Søk om AdSense på [adsense.google.com](https://adsense.google.com) når siden har eget domene og litt trafikk.
3. Når siden er godkjent, slår du på samtykkemeldingen i AdSense under **Privacy & messaging** → **GDPR**. Den er gratis og oppfyller kravene i Norge og EU, så du trenger ikke lage en egen cookie-banner.
4. Lag annonseenheter i AdSense, og fyll inn i `js/config.js`:
   ```js
   ads: {
     enabled: true,
     client: "ca-pub-1234567890123456",
     slots: { forside: "1111111111", spill: "2222222222" },
   },
   ```
5. AdSense ber deg også legge en `ads.txt`-fil i roten av siden. Lag filen i repoet med teksten de gir deg.

Reklameplassene ligger under spillkortene på forsiden og under topplista på hver spillside. De er skjult så lenge reklame er slått av.

---

## Bytte tema til andre høytider

Temaene ligger i `js/themes.js`, og farger per tema ligger øverst i `css/style.css`. Det finnes allerede et påsketema.

- **Prøv et tema:** legg `?tema=paske` bak adressen, for eksempel `minispill.pages.dev/?tema=paske`.
- **Bytt for hele siden:** endre `theme: "jul"` til `theme: "paske"` i `js/config.js`, og endre gjerne `siteName`.
- **Nytt tema:** kopier `jul`-blokken i `js/themes.js`, gi den et nytt navn (f.eks. `halloween`), og legg til en fargeblokk `body[data-theme="halloween"]` i `css/style.css`.

Highscore-listene er felles for alle temaer.

## Legge til flere spill senere

Et nytt spill trenger en side i `spill/`, et skript i `js/spill/`, tekster i hvert tema i `js/themes.js`, en linje i `GAMES` og `GAME_LIST` i `js/core.js`, og et nytt navn i `scores_game_ok` i `supabase/oppsett.sql` (kjør filen på nytt i Supabase).

Ordene i Juleordet ligger i `js/themes.js` under `ord.words`. Legg gjerne til flere, så lenge de har fem bokstaver. Spillet godtar alle gjetninger på fem bokstaver, fordi det ikke har en full norsk ordliste.

Mangler et spill i et tema, vises det ikke på forsiden når det temaet er på. Pepperkakerace finnes for eksempel bare i juletemaet.

## Utfor i Bormio

Løypa følger formen, lengden (3442 m), fallhøyden (1023 m) og stedsnavnene til Stelvio i Bormio, men er en forenklet tolkning. Tidene på topplista kan ikke sammenlignes etter at løypa eller farten er endret.

- **Løypa:** tabellen `KEYS` i `js/spill/utfor/bane.js` styrer fall, svinger, tverrhelling og bredde. Porter og hopp ligger i samme fil.
- **Fart og styring:** ligger i `js/spill/utfor.js`. Mobil: hold på siden du vil svinge mot. Bom på en port, eller rett gjennom et flagg, gir 3 sekunder tillegg.
- **Løperen:** `js/spill/utfor/loper.js`. **Fjell, skog, nett og publikum:** `js/spill/utfor/verden.js`.
- **Teste trinnvis:** åpne `spill/utfor.html?debug` og bruk `utforDebug` i konsollen. `utforDebug.auto(1)` lar løperen kjøre selv.
- Bildet på forsiden er `img/utfor.jpg` (1200 × 520).

## Dam i hytta

Reglene er vanlig dam på 8 × 8 ruter, slik [Store norske leksikon](https://snl.no/dam_-_brettspill) beskriver dem: man må slå når man kan, brikkene kan slå bakover, og damen går så langt hun vil. En brikke som kommer til siste rad midt i et slag og kan slå videre, blir først dame hvis den ender der. Uavgjort blir det når samme stilling kommer tre ganger, eller etter 20 trekk hver uten slag eller vanlige brikkeflytt.

- **Vanskelighetsgrad:** `LEVELS` i `js/spill/dam/regler.js`. `depth` er hvor mange trekk fram motstanderen ser, `slip` hvor ofte den spiller uten å tenke, og `blur` hvor upresist den vurderer stillingen.
- **Motstanderne:** navn og replikker ligger i `INFO` i `js/spill/dam/motstander.js`, og figurene bygges i `BUILD` i samme fil.
- **Testing:** `spill/dam.html?debug` stopper bildeløkka og gir `window.damDebug`.

## Pepperkakerace

- **Endre banen:** punktene banen går gjennom ligger øverst i `js/spill/race/bane.js`. Hopp, turbofelt, godteri og kullbiter ligger i samme fil. Tidene på topplista kan ikke sammenlignes etter en slik endring.
- **Endre farten:** se `TOP_SPEED` og `BOOST_SPEED` øverst i `js/spill/race.js`. `LAPS` er antall runder.
- **Kvalitet:** spillet senker oppløsning og effekter av seg selv på trege maskiner.

## Nissens sledetur

- **Vanskelighetsgrad:** i `step` i `js/spill/slede.js` står farten (`cruise`) og hvor fort stjernestøvet minker (`dust -=`). `RUSH_AT` er antall treff på rad som gir stjerneskudd.
- **Hindringer:** kirke, gran, luftballong og «God jul»-portal ligger i `KINDS` i samme fil.
- **Landskapet:** husene, skogen og elva lages i `js/spill/slede/verden.js`.
- **Testing:** `spill/slede.html?debug` stopper bildeløkka og gir `window.sledeDebug`, så spillet kan kjøres trinn for trinn.

## Pakketårnet

- **Vanskelighet:** `SWING` og `swingSpeed` i `js/spill/tarn.js` styrer hvor langt og fort pakkene svinger. Størrelsen på pakkene settes i `newGift`. `PERFECT` i `js/spill/tarn/fysikk.js` er hvor nær midten et perfekt treff må være.
- **Når tårnet velter:** hver gang en pakke er landet, regnes tyngdepunktet ut for alt som ligger over hver pakke. Mangler det støtte ett sted, slippes alt over løs.
- **Fysikkbiblioteket:** `js/vendor/cannon.min.js` er cannon-es 0.20.0, pakket med samme esbuild-kommando som under, men med `export * from "cannon-es";` som inngang og `--global-name=CANNON`.
- **Prøve uten animasjon:** `spill/tarn.html?stille` tegner bare når `Pakketarn.debug.update(sekunder)` og `Pakketarn.debug.render()` kalles fra konsollen.

### Oppdatere three.js

`js/vendor/three.min.js` er hele three.js 0.188.0 pluss noen tillegg (listen står i `js/vendor/three-inngang.js`), felles for alle 3D-spill. Slik lages den på nytt, i en tom mappe med en kopi av `three-inngang.js`:

```
npm install three@0.188.0 esbuild
npx esbuild three-inngang.js --bundle --minify --format=iife --global-name=THREE --target=es2020 --outfile=three.min.js
```
