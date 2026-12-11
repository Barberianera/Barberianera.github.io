(() => {
  "use strict";
  const cfg = window.BARBERIA_CONFIG;
  const $ = (s, root = document) => root.querySelector(s);
  const money = value => `${new Intl.NumberFormat(cfg.locale, { maximumFractionDigits: 3 }).format(value)} ${cfg.currency}`;
  const tunisianDateString = () => new Intl.DateTimeFormat("en-CA", {
    timeZone: cfg.timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());

  document.addEventListener("DOMContentLoaded", () => {
    $("#year").textContent = new Date().getFullYear();

    const burger = $("#burger");
    const navLinks = $("#navLinks");
    burger.addEventListener("click", () => {
      const opened = navLinks.classList.toggle("open");
      burger.setAttribute("aria-expanded", String(opened));
    });
    navLinks.querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
      navLinks.classList.remove("open");
      burger.setAttribute("aria-expanded", "false");
    }));

    // Services
    const servicesGrid = $("#servicesGrid");
    const serviceSelect = $("#service");
    cfg.services.forEach(service => {
      const card = document.createElement("article");
      card.className = "service-card";
      card.innerHTML = `<div><h3></h3><p class="muted"></p></div><strong></strong><button type="button" class="text-button">Choisir</button>`;
      card.querySelector("h3").textContent = service.name;
      card.querySelector(".muted").textContent = `${service.duration} min`;
      card.querySelector("strong").textContent = money(service.price);
      card.querySelector("button").addEventListener("click", () => {
        serviceSelect.value = service.id;
        updateTotal();
        $("#booking").scrollIntoView({ behavior: "smooth" });
      });
      servicesGrid.appendChild(card);
      const option = document.createElement("option");
      option.value = service.id;
      option.textContent = `${service.name} · ${service.duration} min · ${money(service.price)}`;
      serviceSelect.appendChild(option);
    });

    const dateInput = $("#bookingDate");
    const timeSelect = $("#bookingTime");
    const homeToggle = $("#bookingHome");
    const homeService = $("#homeService");
    dateInput.min = tunisianDateString();

    function selectedService() {
      return cfg.services.find(s => s.id === serviceSelect.value);
    }
    function setHomeService(value) {
      homeToggle.checked = value;
      homeService.checked = value;
      updateTotal();
      loadSlots();
    }
    function updateTotal() {
      const service = selectedService();
      $("#estimatedTotal").textContent = service
        ? money(service.price + (homeToggle.checked ? cfg.homeServiceFee : 0))
        : "— TND";
    }
    serviceSelect.addEventListener("change", () => { updateTotal(); loadSlots(); });
    homeToggle.addEventListener("change", () => setHomeService(homeToggle.checked));
    homeService.addEventListener("change", () => setHomeService(homeService.checked));

    async function loadSlots() {
      timeSelect.innerHTML = "";
      timeSelect.disabled = true;
      const date = dateInput.value;
      const service = selectedService();
      if (!date || !service) {
        timeSelect.add(new Option("Choisissez une prestation et une date", ""));
        return;
      }
      if (date < tunisianDateString()) {
        timeSelect.add(new Option("Cette date est passée", ""));
        return;
      }
      if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
        timeSelect.add(new Option("Backend à configurer — voir README", ""));
        return;
      }
      timeSelect.add(new Option("Chargement des disponibilités…", ""));
      try {
        const url = `${cfg.supabaseUrl.replace(/\/$/, "")}/functions/v1/create-booking?date=${encodeURIComponent(date)}`;
        const response = await fetch(url, { headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${cfg.supabaseAnonKey}` } });
        if (!response.ok) throw new Error("Impossible de charger les disponibilités.");
        const data = await response.json();
        const busyIntervals = (data.bookings || []).map(item => ({
          start: Number(item.startMinutes),
          end: Number(item.endMinutes)
        }));
        timeSelect.innerHTML = "";
        timeSelect.add(new Option("Choisissez une heure", ""));
        const [startH, startM] = cfg.openingHours.start.split(":").map(Number);
        const [endH, endM] = cfg.openingHours.end.split(":").map(Number);
        const start = startH * 60 + startM, end = endH * 60 + endM;
        const interval = cfg.slotIntervalMinutes || 30;
        const nowParts = new Intl.DateTimeFormat("en-GB", {
          timeZone: cfg.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        }).formatToParts(new Date());
        const nowMinutes = Number(nowParts.find(p => p.type === "hour").value) * 60 +
          Number(nowParts.find(p => p.type === "minute").value);
        const today = date === tunisianDateString();
        const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
        if (cfg.openingHours.closedWeekdays.includes(weekday)) {
          timeSelect.innerHTML = "";
          timeSelect.add(new Option("Fermé ce jour-là", ""));
          return;
        }
        let count = 0;
        for (let m = start; m + service.duration <= end; m += interval) {
          const hh = String(Math.floor(m / 60)).padStart(2, "0");
          const mm = String(m % 60).padStart(2, "0");
          const slot = `${hh}:${mm}`;
          if (today && m <= nowMinutes) continue;
          const overlaps = busyIntervals.some(item => m < item.end && (m + service.duration) > item.start);
          if (overlaps) continue;
          timeSelect.add(new Option(slot, slot));
          count++;
        }
        if (!count) timeSelect.add(new Option("Aucun créneau disponible", ""));
        timeSelect.disabled = false;
      } catch (err) {
        timeSelect.innerHTML = "";
        timeSelect.add(new Option("Erreur de disponibilité — réessayez", ""));
        showMessage(err.message, "error");
      }
    }
    dateInput.addEventListener("change", loadSlots);

    function showMessage(message, type) {
      const el = $("#bookingMessage");
      el.textContent = message;
      el.className = `form-message ${type || ""}`;
    }

    $("#bookingForm").addEventListener("submit", async event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
        showMessage("Le formulaire n’est pas encore connecté au backend. Suivez les étapes du README avant d’accepter des réservations.", "error");
        return;
      }
      const service = selectedService();
      const formData = new FormData(form);
      const payload = {
        service_id: service.id,
        service_name: service.name,
        duration_minutes: service.duration,
        price_tnd: service.price + (homeToggle.checked ? cfg.homeServiceFee : 0),
        date: formData.get("date"),
        time: formData.get("time"),
        name: formData.get("name").trim(),
        email: formData.get("email").trim(),
        phone: formData.get("phone").trim(),
        home_service: homeToggle.checked,
        address: formData.get("address").trim(),
        notes: formData.get("notes").trim()
      };
      const submit = $("#submitBooking");
      submit.disabled = true;
      submit.textContent = "Envoi en cours…";
      showMessage("", "");
      try {
        const response = await fetch(`${cfg.supabaseUrl.replace(/\/$/, "")}/functions/v1/create-booking`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: cfg.supabaseAnonKey,
            Authorization: `Bearer ${cfg.supabaseAnonKey}`
          },
          body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => ({}));
        if (response.status === 409) throw new Error("Ce créneau vient d’être réservé. Choisissez une autre heure.");
        if (!response.ok) throw new Error(result.error || "L’envoi a échoué. Réessayez ou contactez-nous par email.");
        showMessage("Demande envoyée ! Nous vous contacterons pour confirmer le rendez-vous.", "success");
        form.reset();
        dateInput.min = tunisianDateString();
        timeSelect.innerHTML = "";
        timeSelect.add(new Option("Choisissez d’abord une date", ""));
        timeSelect.disabled = true;
        updateTotal();
      } catch (err) {
        showMessage(err.message, "error");
      } finally {
        submit.disabled = false;
        submit.textContent = "Envoyer la demande";
      }
    });
    updateTotal();
  });
})();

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
