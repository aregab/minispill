/*
 * Temaer for høytider. Hvert tema bestemmer farger (i css/style.css, via
 * data-theme på <body>), tekster og symbolene spillene bruker.
 * For å lage et nytt tema: kopier "jul", gi det et nytt navn og endre verdiene.
 */
window.MINISPILL_THEMES = {
  jul: {
    label: "Jul",
    tagline: "Små spill med topplister. Utfordre familien mellom pepperkakene.",
    falling: "❄",
    games: {
      dam: {
        title: "Dam i hytta",
        icon: "👑",
        color: "#7a2a1c",
        intro: "Spill dam ved kjøkkenbordet mot smånissen, snømannen eller nissemor. Velg vanskelighetsgrad og vinn på kortest mulig tenketid.",
      },
      slede: {
        title: "Nissens sledetur",
        icon: "🛷",
        color: "#2b4c9e",
        intro: "Fly nissens slede gjennom julenatta. Slipp pakkene i pipene som lyser, og styr unna kirketårn og luftballonger.",
      },
      race: {
        title: "Pepperkakerace",
        icon: "🏎️",
        color: "#e8538f",
        intro: "Kjør pepperkakebilen to runder gjennom godteriland. Raskeste tid vinner.",
      },
      tarn: {
        title: "Pakketårnet",
        icon: "🎁",
        color: "#23418f",
        intro: "Slipp pakkene fra ballongen og bygg et tårn fra juletorget og opp til nordlyset. Høyest tårn vinner.",
      },
      ord: {
        title: "Juleordet",
        icon: "🔤",
        color: "#1f7a3a",
        intro: "Gjett det hemmelige juleordet på fem bokstaver. Grønn betyr riktig plass, gul betyr at bokstaven er med et annet sted.",
        words: [
          "NISSE", "GAVER", "KAKER", "JULEN", "SLEDE", "ENGEL", "KIRKE", "SALME", "LYSET", "KRANS", "PAKKE", "GLØGG", "RIBBE", "KULDE", "FROST", "PYNTE", "KULER", "KANEL", "FIKEN", "EPLER", "BAKST", "STEKE", "OVNEN", "TAKET", "FNUGG", "MØRKE", "KVELD", "GLEDE", "ØNSKE", "LYKTE", "HYGGE", "STALL", "HYRDE", "MARIA", "JOSEF", "OKSEN", "KONGE", "MIRRA", "KLIPP", "PAPIR", "KANEN", "GAVEN", "SNØEN", "GRANA", "TREET", "KUBBE", "KAKAO", "LAMPE", "SIRUP", "FEIRE", "SYNGE", "TENNE", "DANSE", "VARME", "STUEN",
        ],
      },
      fang: {
        title: "Pepperkakeregn",
        icon: "🍪",
        color: "#a0522d",
        intro: "Pepperkakene ramler ned på det snødekte taket og triller utfor kanten. Fang dem i kurven, men pass deg for kullbitene.",
        good: ["🍪", "🍬", "🍩", "⭐"],
        bad: "⚫",
        catcher: "🧺",
        roof: "#7a1f1f",
      },
      pipe: {
        title: "Pipeslipp",
        icon: "🛷",
        color: "#2b4c9e",
        intro: "Fly over hustakene og slipp gavene rett ned i pipa. Bommer du tre ganger, er turen over.",
        sleigh: "🛷",
        puller: "🦌",
        gift: "🎁",
      },
      utfor: {
        title: "Utfor i Bormio",
        icon: "⛷️",
        color: "#1d4fa8",
        intro: "Sett utfor i en løype etter modell av Stelvio i Bormio: 3442 meter lang, 1023 meter fall og fart på over 130 km/t. Hold linja og jag beste tid.",
      },
      slange: {
        title: "Sledeslangen",
        color: "#c8102e",
        icon: "🦌",
        intro: "Styr reinsdyret, plukk opp gavene og bygg verdens lengste gavetog.",
        head: "🦌",
        food: ["🎁", "🍪", "🍬", "🧦"],
        body: ["#c8102e", "#1f7a3a"],
      },
      gaver: {
        title: "Gavestabelen",
        color: "#b8860b",
        icon: "🎁",
        intro: "Skyv like gaver sammen til de blir større. Klarer du å nå stjernen?",
        // Symbol for 2, 4, 8, ... Siste symbol gjentas for enda høyere tall.
        tiles: ["❄️", "🍬", "🍪", "🧦", "🔔", "🕯️", "⛄", "🦌", "🎄", "🎅", "⭐", "🌟"],
      },
      sveiper: {
        title: "Nissesveiperen",
        color: "#3b6e8f",
        icon: "🎅",
        intro: "Rampenissen har gjemt kullbiter i snøen. Rydd alle trygge ruter uten å treffe en.",
        mine: "⚫",
        flag: "🎄",
        boom: "💥",
      },
    },
  },

  paske: {
    label: "Påske",
    tagline: "Små spill med topplister, til hytta og påskefjellet.",
    falling: "✿",
    games: {
      ord: {
        title: "Påskeordet",
        icon: "🔤",
        color: "#6a9f1c",
        intro: "Gjett det hemmelige påskeordet på fem bokstaver. Grønn betyr riktig plass, gul betyr at bokstaven er med et annet sted.",
        words: [
          "PÅSKE", "EGGET", "HYTTE", "SOLEN", "FJELL", "KRIMI", "SMØRE", "LØYPE", "HAREN", "KANIN", "GRESS", "KVIST", "BAKKE", "VÅREN", "LYSET", "VARME",
        ],
      },
      fang: {
        title: "Eggeregn",
        icon: "🥚",
        color: "#e07a00",
        intro: "Eggene ramler ned på hyttetaket og triller utfor kanten. Fang dem i kurven, men pass deg for steinene.",
        good: ["🥚", "🍫", "🍊"],
        bad: "⚫",
        catcher: "🧺",
        roof: "#8a5a2b",
      },
      pipe: {
        title: "Påskeposten",
        icon: "🐇",
        color: "#3f8fd2",
        intro: "Fly over hyttene og slipp påskeeggene ned i pipa.",
        sleigh: "🧺",
        puller: "🐇",
        gift: "🥚",
      },
      utfor: {
        title: "Utfor i Bormio",
        icon: "⛷️",
        color: "#1d4fa8",
        intro: "Sett utfor i en løype etter modell av Stelvio i Bormio: 3442 meter lang, 1023 meter fall og fart på over 130 km/t. Hold linja og jag beste tid.",
      },
      slange: {
        title: "Kyllingtoget",
        color: "#f2b705",
        icon: "🐥",
        intro: "Led kyllingen rundt og samle påskeegg.",
        head: "🐥",
        food: ["🥚", "🍫", "🍊"],
        body: ["#f2b705", "#f28c28"],
      },
      gaver: {
        title: "Eggestabelen",
        color: "#d96aa0",
        icon: "🥚",
        intro: "Skyv like egg sammen til de blir større.",
        tiles: ["🌱", "🌷", "🥚", "🐣", "🐥", "🐔", "🍫", "🍊", "🎿", "🏔️", "☀️", "🌞"],
      },
      sveiper: {
        title: "Eggjakten",
        color: "#5aa36e",
        icon: "🐰",
        intro: "Finn alle trygge ruter uten å tråkke på et råttent egg.",
        mine: "🥚",
        flag: "🚩",
        boom: "💥",
      },
    },
  },
};
