/*
 * Temaer for høytider. Hvert tema bestemmer farger (i css/style.css, via
 * data-theme på <body>), tekster og symbolene spillene bruker.
 * For å lage et nytt tema: kopier "jul", gi det et nytt navn og endre verdiene.
 */
window.MINISPILL_THEMES = {
  jul: {
    label: "Jul",
    tagline: "Tre små spill å kose seg med i julestria",
    falling: "❄",
    games: {
      slange: {
        title: "Sledeslangen",
        icon: "🦌",
        intro: "Styr reinsdyret, plukk opp gavene og bygg verdens lengste gavetog.",
        head: "🦌",
        food: ["🎁", "🍪", "🍬", "🧦"],
        body: ["#c8102e", "#1f7a3a"],
      },
      gaver: {
        title: "Gavestabelen",
        icon: "🎁",
        intro: "Skyv like gaver sammen til de blir større. Klarer du å nå stjernen?",
        // Symbol for 2, 4, 8, ... Siste symbol gjentas for enda høyere tall.
        tiles: ["❄️", "🍬", "🍪", "🧦", "🔔", "🕯️", "⛄", "🦌", "🎄", "🎅", "⭐", "🌟"],
      },
      sveiper: {
        title: "Nissesveiperen",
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
    tagline: "Tre små spill til påskefjellet",
    falling: "✿",
    games: {
      slange: {
        title: "Kyllingtoget",
        icon: "🐥",
        intro: "Led kyllingen rundt og samle påskeegg.",
        head: "🐥",
        food: ["🥚", "🍫", "🍊"],
        body: ["#f2b705", "#f28c28"],
      },
      gaver: {
        title: "Eggestabelen",
        icon: "🥚",
        intro: "Skyv like egg sammen til de blir større.",
        tiles: ["🌱", "🌷", "🥚", "🐣", "🐥", "🐔", "🍫", "🍊", "🎿", "🏔️", "☀️", "🌞"],
      },
      sveiper: {
        title: "Eggjakten",
        icon: "🐰",
        intro: "Finn alle trygge ruter uten å tråkke på et råttent egg.",
        mine: "🥚",
        flag: "🚩",
        boom: "💥",
      },
    },
  },
};
