(() => {
  "use strict";

  const cfg = window.BARBERIA_CONFIG;
  const $ = (selector, root = document) => root.querySelector(selector);
  const money = value => `${new Intl.NumberFormat(cfg.locale, { maximumFractionDigits: 3 }).format(value)} ${cfg.currency}`;

  const tunisianDateString = () => new Intl.DateTimeFormat("en-CA", {
    timeZone: cfg.timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());

  function jsonp(params) {
    return new Promise((resolve, reject) => {
      const callbackName = "barberiaJsonp_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
      const script = document.createElement("script");
      const query = new URLSearchParams({ ...params, callback: callbackName, _: String(Date.now()) });
      const timeout = window.setTimeout(() => finish(new Error("Le serveur de réservation ne répond pas. Réessayez.")), 12000);

      function finish(error, data) {
        window.clearTimeout(timeout);
        delete window[callbackName];
        script.remove();
        if (error) reject(error);
        else resolve(data);
      }

      window[callbackName] = data => finish(null, data);
      script.onerror = () => finish(new Error("Impossible de contacter le calendrier Google. Vérifiez le déploiement Apps Script."));
      script.src = `${cfg.apiUrl}?${query.toString()}`;
      document.head.appendChild(script);
    });
  }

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
        loadSlots();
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
    const form = $("#bookingForm");
    const submit = $("#submitBooking");
    dateInput.min = tunisianDateString();

    function selectedService() {
      return cfg.services.find(service => service.id === serviceSelect.value);
    }

    function updateTotal() {
      const service = selectedService();
      $("#estimatedTotal").textContent = service
        ? money(service.price + (homeToggle.checked ? cfg.homeServiceFee : 0))
        : "— TND";
    }

    function showMessage(message, type) {
      const element = $("#bookingMessage");
      element.textContent = message;
      element.className = `form-message ${type || ""}`;
    }

    function syncHomeToggle(value) {
      homeToggle.checked = value;
      homeService.checked = value;
      updateTotal();
    }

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

      timeSelect.add(new Option("Chargement des disponibilités…", ""));
      showMessage("", "");

      try {
        const result = await jsonp({
          action: "availability",
          date,
          service: service.name
        });
        if (result.error) throw new Error(result.error);

        timeSelect.innerHTML = "";
        timeSelect.add(new Option("Choisissez une heure", ""));
        const slots = result.availableSlots || [];

        slots.forEach(slot => {
          timeSelect.add(new Option(`${slot.start} – ${slot.end}`, slot.start));
        });

        if (!slots.length) {
          timeSelect.add(new Option("Aucun créneau disponible", ""));
        }
        timeSelect.disabled = false;
      } catch (error) {
        timeSelect.innerHTML = "";
        timeSelect.add(new Option("Erreur de disponibilité — réessayez", ""));
        showMessage(error.message, "error");
      }
    }

    serviceSelect.addEventListener("change", () => {
      updateTotal();
      loadSlots();
    });
    dateInput.addEventListener("change", loadSlots);
    homeToggle.addEventListener("change", () => syncHomeToggle(homeToggle.checked));
    homeService.addEventListener("change", () => syncHomeToggle(homeService.checked));

    async function waitUntilSlotIsBlocked(date, serviceName, startTime) {
      // Apps Script ContentService is cross-origin. POST is sent as a simple
      // text/plain request; a JSONP read confirms that the slot was recorded.
      for (let attempt = 0; attempt < 8; attempt++) {
        await new Promise(resolve => window.setTimeout(resolve, 1000));
        const result = await jsonp({
          action: "availability",
          date,
          service: serviceName
        });
        if (result.error) throw new Error(result.error);
        const stillAvailable = (result.availableSlots || []).some(slot => slot.start === startTime);
        if (!stillAvailable) return true;
      }
      return false;
    }

    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;

      const service = selectedService();
      const formData = new FormData(form);
      const date = String(formData.get("date") || "");
      const startTime = String(formData.get("time") || "");

      if (!service || !date || !startTime) {
        showMessage("Choisissez une prestation, une date et une heure.", "error");
        return;
      }

      submit.disabled = true;
      submit.textContent = "Vérification du créneau…";
      showMessage("", "");

      try {
        // Check once more immediately before attempting to reserve.
        const latest = await jsonp({
          action: "availability",
          date,
          service: service.name
        });
        const stillFree = (latest.availableSlots || []).some(slot => slot.start === startTime);
        if (!stillFree) {
          await loadSlots();
          throw new Error("Ce créneau vient d’être pris. Choisissez une autre heure.");
        }

        const payload = {
          action: "book",
          date,
          startTime,
          service: service.name,
          customerName: String(formData.get("name") || "").trim(),
          phone: String(formData.get("phone") || "").trim(),
          email: String(formData.get("email") || "").trim()
        };

        submit.textContent = "Envoi de la réservation…";
        await fetch(cfg.apiUrl, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify(payload)
        });

        submit.textContent = "Confirmation…";
        const saved = await waitUntilSlotIsBlocked(date, service.name, startTime);
        if (!saved) {
          throw new Error("Nous n’avons pas pu vérifier l’enregistrement. Vérifiez votre feuille Google avant de réessayer afin d’éviter un doublon.");
        }

        showMessage("Votre rendez-vous est enregistré. Merci !", "success");
        form.reset();
        dateInput.min = tunisianDateString();
        timeSelect.innerHTML = "";
        timeSelect.add(new Option("Choisissez d’abord une date", ""));
        timeSelect.disabled = true;
        syncHomeToggle(false);
      } catch (error) {
        showMessage(error.message || "La réservation n’a pas pu être vérifiée. Veuillez réessayer.", "error");
        await loadSlots();
      } finally {
        submit.disabled = false;
        submit.textContent = "Réserver mon rendez-vous";
      }
    });

    updateTotal();
  });
})();
