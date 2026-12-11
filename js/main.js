(() => {
  "use strict";

  const cfg = window.BARBERIA_CONFIG;
  const $ = (selector, root = document) => root.querySelector(selector);
  const money = value => `${new Intl.NumberFormat(cfg.locale, { maximumFractionDigits: 3 }).format(value)} ${cfg.currency}`;

  const tunisianDateString = () => new Intl.DateTimeFormat("en-CA", {
    timeZone: cfg.timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());

  let supabaseClientPromise = null;
  async function getSignedInAccessToken() {
    if (!window.BARBERIA_SUPABASE?.url || !window.BARBERIA_SUPABASE?.anonKey) return "";
    if (!supabaseClientPromise) {
      supabaseClientPromise = import("https://esm.sh/@supabase/supabase-js@2")
        .then(({ createClient }) => createClient(window.BARBERIA_SUPABASE.url, window.BARBERIA_SUPABASE.anonKey));
    }
    const client = await supabaseClientPromise;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session?.access_token || "";
  }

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
    const form = $("#bookingForm");
    const submit = $("#submitBooking");
    const slotsContainer = $("#bookingSlots");
    const calendarDays = $("#calendarDays");
    const calendarMonth = $("#calendarMonth");
    const calendarSelectedDate = $("#calendarSelectedDate");
    const calendarPrev = $("#calendarPrev");
    const calendarNext = $("#calendarNext");
    let calendarCursor = new Date(tunisianDateString() + "T12:00:00");
    let selectedDate = "";
    dateInput.min = tunisianDateString();

    function localDateString(date) {
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
    }

    function renderCalendar() {
      const year = calendarCursor.getFullYear();
      const month = calendarCursor.getMonth();
      calendarMonth.textContent = new Intl.DateTimeFormat("fr-TN", { month: "long", year: "numeric" }).format(calendarCursor);
      calendarSelectedDate.textContent = selectedDate
        ? "Date sélectionnée : " + new Intl.DateTimeFormat("fr-TN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Tunis" }).format(new Date(selectedDate + "T12:00:00"))
        : "Sélectionnez un jour (jour / mois / année)";
      calendarDays.innerHTML = "";
      const firstDay = new Date(year, month, 1).getDay();
      const offset = (firstDay + 6) % 7;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const today = tunisianDateString();
      calendarPrev.disabled = year === Number(today.slice(0, 4)) && month === Number(today.slice(5, 7)) - 1;

      for (let i = 0; i < offset; i++) {
        const blank = document.createElement("span");
        blank.className = "calendar-blank";
        calendarDays.appendChild(blank);
      }
      for (let day = 1; day <= daysInMonth; day++) {
        const date = localDateString(new Date(year, month, day, 12));
        const weekday = new Date(year, month, day, 12).getDay();
        const button = document.createElement("button");
        button.type = "button";
        button.className = "calendar-day";
        button.textContent = String(day);
        button.disabled = date < today || weekday === 0;
        if (date === selectedDate) button.classList.add("selected");
        if (date === today) button.classList.add("today");
        button.setAttribute("aria-label", date + (weekday === 0 ? ", fermé" : ""));
        button.addEventListener("click", () => {
          selectedDate = date;
          dateInput.value = date;
          renderCalendar();
          loadSlots();
        });
        calendarDays.appendChild(button);
      }
    }

    calendarPrev.addEventListener("click", () => {
      calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1, 12);
      renderCalendar();
    });
    calendarNext.addEventListener("click", () => {
      calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1, 12);
      renderCalendar();
    });
    renderCalendar();

    function selectedService() {
      return cfg.services.find(service => service.id === serviceSelect.value);
    }

    function updateTotal() {
      const service = selectedService();
      $("#estimatedTotal").textContent = service ? money(service.price) : "— TND";
    }

    function showMessage(message, type) {
      const element = $("#bookingMessage");
      element.textContent = message;
      element.className = `form-message ${type || ""}`;
    }

    async function loadSlots() {
      timeSelect.innerHTML = "";
      timeSelect.disabled = true;
      slotsContainer.innerHTML = "";
      const date = dateInput.value;
      const service = selectedService();

      if (!date || !service) {
        slotsContainer.innerHTML = '<p class="slots-placeholder">Choisissez une prestation et une date.</p>';
        return;
      }
      if (date < tunisianDateString()) {
        slotsContainer.innerHTML = '<p class="slots-placeholder">Cette date est passée.</p>';
        return;
      }

      slotsContainer.innerHTML = '<p class="slots-placeholder">Chargement des disponibilités…</p>';
      showMessage("", "");

      try {
        const result = await jsonp({ action: "availability", date, service: service.name });
        if (result.error) throw new Error(result.error);

        const available = new Set((result.availableSlots || []).map(slot => slot.start));
        const [year, month, day] = date.split("-").map(Number);
        const weekday = new Date(year, month - 1, day, 12).getDay();
        const slots = [];
        const [openHour, openMinute] = cfg.openingHours.start.split(":").map(Number);
        const [closeHour, closeMinute] = cfg.openingHours.end.split(":").map(Number);
        const latestStart = closeHour * 60 + closeMinute - service.duration - 10;

        for (let minute = openHour * 60 + openMinute; minute <= latestStart; minute += cfg.slotIntervalMinutes) {
          slots.push(String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0"));
        }

        slotsContainer.innerHTML = "";
        if (weekday === 0 || !slots.length) {
          slotsContainer.innerHTML = '<p class="slots-placeholder">Aucun créneau ce jour-là.</p>';
          return;
        }

        slots.forEach(startTime => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "time-slot";
          button.textContent = startTime;
          const free = available.has(startTime);
          button.disabled = !free;
          button.classList.add(free ? "is-available" : "is-unavailable");
          button.setAttribute("aria-label", startTime + (free ? ", disponible" : ", indisponible"));
          if (free) {
            button.addEventListener("click", () => {
              timeSelect.innerHTML = "";
              timeSelect.add(new Option(startTime, startTime, true, true));
              timeSelect.disabled = false;
              slotsContainer.querySelectorAll(".time-slot").forEach(item => item.classList.remove("chosen"));
              button.classList.add("chosen");
            });
          }
          slotsContainer.appendChild(button);
        });
        if (!available.size) {
          const note = document.createElement("p");
          note.className = "slots-placeholder";
          note.textContent = "Tous les créneaux sont réservés pour cette date.";
          slotsContainer.appendChild(note);
        }
      } catch (error) {
        slotsContainer.innerHTML = '<p class="slots-placeholder">Impossible de charger les créneaux.</p>';
        showMessage(error.message, "error");
      }
    }
    serviceSelect.addEventListener("change", () => {
      updateTotal();
      loadSlots();
    });
    dateInput.addEventListener("change", loadSlots);

    async function waitUntilBookingSaved(bookingId) {
      // Apps Script ContentService is cross-origin. POST is sent as a simple
      // text/plain request; a JSONP read confirms that the slot was recorded.
      for (let attempt = 0; attempt < 8; attempt++) {
        await new Promise(resolve => window.setTimeout(resolve, 1000));
        const result = await jsonp({ action: "bookingStatus", bookingId });
        if (result.error) throw new Error(result.error);
        if (result.saved === true) return true;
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

        const bookingId = (window.crypto && crypto.randomUUID)
          ? crypto.randomUUID()
          : "bn-" + Date.now() + "-" + Math.floor(Math.random() * 1000000000);
        const accessToken = await getSignedInAccessToken();
        const payload = {
          action: "book",
          bookingId,
          date,
          startTime,
          service: service.name,
          customerName: String(formData.get("name") || "").trim(),
          phone: String(formData.get("phone") || "").trim(),
          email: String(formData.get("email") || "").trim(),
          accessToken
        };

        submit.textContent = "Envoi de la réservation…";
        await fetch(cfg.apiUrl, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: JSON.stringify(payload)
        });

        submit.textContent = "Confirmation…";
        const saved = await waitUntilBookingSaved(bookingId);
        if (!saved) {
          throw new Error("Nous n’avons pas pu vérifier cette réservation. Ne la soumettez pas à nouveau avant d’avoir vérifié votre feuille Google.");
        }

        showMessage("Votre rendez-vous est enregistré. Merci !", "success");
        form.reset();
        dateInput.min = tunisianDateString();
        timeSelect.innerHTML = "";
        timeSelect.add(new Option("Choisissez d’abord une date", ""));
        timeSelect.disabled = true;
        selectedDate = "";
        dateInput.value = "";
        calendarCursor = new Date(tunisianDateString() + "T12:00:00");
        renderCalendar();
        slotsContainer.innerHTML = '<p class="slots-placeholder">Choisissez une date.</p>';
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
