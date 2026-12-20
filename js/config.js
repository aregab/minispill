/*
 * Innstillinger for hele nettsiden.
 * Dette er den eneste filen du normalt trenger å endre.
 */
window.MINISPILL_CONFIG = {
  // Navnet som vises øverst på siden.
  siteName: "Julespill",

  // Hvilket tema som brukes: "jul" eller "paske". Nye temaer legges i js/themes.js.
  // Du kan teste et tema uten å endre her ved å legge ?tema=paske bak adressen.
  theme: "jul",

  // Felles highscore-liste på nett (Supabase). La feltene stå tomme for å
  // lagre highscore bare i nettleseren til den som spiller.
  // Finn verdiene i Supabase under Project Settings -> API.
  supabase: {
    url: "",      // f.eks. "https://abcdefgh.supabase.co"
    anonKey: "",  // den offentlige nøkkelen ("anon" eller "publishable"), ALDRI "service_role"/"secret"
  },

  // Reklame (Google AdSense). Slå på først når AdSense har godkjent siden.
  ads: {
    enabled: false,
    client: "",   // f.eks. "ca-pub-1234567890123456"
    slots: {
      // Annonseenhet-ID fra AdSense for hver plass på siden.
      forside: "",
      spill: "",
    },
  },
};
