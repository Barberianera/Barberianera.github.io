// Configuration Barberia Nera
window.BARBERIA_CONFIG = {
  currency: "TND",
  locale: "fr-TN",
  timeZone: "Africa/Tunis",
  apiUrl: "https://script.google.com/macros/s/AKfycbz-gMofBLgKXpS7hYX_1k2y_c713f5Rcn27KpOKC5aBiBmX5P7HorGT6-lt4HNvojSL/exec",
  homeServiceFee: 15,
  openingHours: { start: "09:00", end: "19:00", closedWeekdays: [0] },
  slotIntervalMinutes: 15,
  services: [
    { id: "coupe-homme", name: "Coupe Homme", duration: 45, price: 30 },
    { id: "coupe-femme", name: "Coupe Femme", duration: 45, price: 40 },
    { id: "taille-barbe", name: "Taille Barbe", duration: 30, price: 20 },
    { id: "soin-visage", name: "Soin Visage Complet", duration: 30, price: 35 },
    { id: "brushing", name: "Brushing", duration: 15, price: 15 },
    { id: "coloration", name: "Coloration", duration: 60, price: 55 }
  ]
};
