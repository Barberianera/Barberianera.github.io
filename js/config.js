// Modifiez ici les prix, durées et horaires de Barberia Nera.
// Les prix ci-dessous sont des EXEMPLES en TND : confirmez-les avant publication.
window.BARBERIA_CONFIG = {
  currency: "TND",
  locale: "fr-TN",
  timeZone: "Africa/Tunis",
  homeServiceFee: 15, // supplément provisoire en TND
  openingHours: { start: "09:00", end: "19:00", closedWeekdays: [0] }, // 0 = dimanche
  slotIntervalMinutes: 30,
  services: [
    { id: "coupe-homme", name: "Coupe Homme", duration: 45, price: 30 },
    { id: "coupe-femme", name: "Coupe Femme", duration: 45, price: 40 },
    { id: "barbe", name: "Taille Barbe", duration: 30, price: 20 },
    { id: "soin-visage", name: "Soin Visage Complet", duration: 30, price: 35 },
    { id: "brushing", name: "Brushing", duration: 15, price: 15 },
    { id: "coloration", name: "Coloration", duration: 60, price: 55 }
  ],
  // À compléter après création du projet Supabase. Ne mettez JAMAIS la service_role key ici.
  supabaseUrl: "",
  supabaseAnonKey: ""
};
