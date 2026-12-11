const CONFIG = {
  timezone: "Africa/Tunis",
  sheetName: "Bookings",
  openingHour: 9,
  closingHour: 19,
  breakMinutes: 10,
  slotIntervalMinutes: 15,
  workingDays: [1, 2, 3, 4, 5, 6],
  supabaseUrl: "https://hvqpvrwamwdxfosmzgsn.supabase.co"
};

const SERVICES = {
  "Coupe Homme": { duration: 45, price: 30 },
  "Coupe Femme": { duration: 45, price: 40 },
  "Taille Barbe": { duration: 30, price: 20 },
  "Soin Visage Complet": { duration: 30, price: 35 },
  "Brushing": { duration: 15, price: 15 },
  "Coloration": { duration: 60, price: 55 }
};

const HEADERS = [
  "Booking ID", "Date", "Start Time", "End Time", "Service",
  "Duration (min)", "Price (TND)", "Customer Name", "Phone",
  "Email", "Status", "Created At"
];

// Run once from the Apps Script editor, attached to the existing spreadsheet.
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Open this script from your Google Sheet.");
  ss.setSpreadsheetTimeZone(CONFIG.timezone);
  let sheet = ss.getSheetByName(CONFIG.sheetName);
  if (!sheet) sheet = ss.insertSheet(CONFIG.sheetName);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  return "Setup completed successfully.";
}

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    let result;
    if (p.action === "services") result = SERVICES;
    else if (p.action === "availability") {
      result = { date: p.date, service: p.service, availableSlots: getAvailableSlots(p.date, p.service) };
    } else if (p.action === "bookingStatus") result = getBookingStatus(p.bookingId);
    else result = { error: "Unknown action." };
    return jsonOutput(result, p.callback);
  } catch (error) {
    return jsonOutput({ error: error.message }, e && e.parameter && e.parameter.callback);
  }
}

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (data.action !== "book") throw new Error("Unknown booking action.");
    return jsonOutput(createBooking(data));
  } catch (error) {
    return jsonOutput({ success: false, error: error.message });
  }
}

function getAvailableSlots(date, serviceName) {
  validateDate(date);
  const service = SERVICES[serviceName];
  if (!service) throw new Error("Invalid service.");
  const day = Utilities.parseDate(date, CONFIG.timezone, "yyyy-MM-dd");
  const weekday = Number(Utilities.formatDate(day, CONFIG.timezone, "u"));
  if (!CONFIG.workingDays.includes(weekday)) return [];
  const now = Number(Utilities.formatDate(new Date(), CONFIG.timezone, "HHmm"));
  const today = Utilities.formatDate(new Date(), CONFIG.timezone, "yyyy-MM-dd");
  const busy = getBusyIntervals(date);
  const slots = [];
  for (let start = CONFIG.openingHour * 60;
       start + service.duration + CONFIG.breakMinutes <= CONFIG.closingHour * 60;
       start += CONFIG.slotIntervalMinutes) {
    const end = start + service.duration;
    const blockedEnd = end + CONFIG.breakMinutes;
    if (date === today) {
      const currentMinutes = Math.floor(now / 100) * 60 + now % 100;
      if (start <= currentMinutes) continue;
    }
    const overlaps = busy.some(x => start < x.end && blockedEnd > x.start);
    if (!overlaps) slots.push({ start: minutesToTime(start), end: minutesToTime(end) });
  }
  return slots;
}

function createBooking(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (!data.bookingId || !/^[A-Za-z0-9_-]{8,100}$/.test(String(data.bookingId))) {
      throw new Error("Invalid booking ID.");
    }
    const service = SERVICES[data.service];
    if (!service) throw new Error("Invalid service.");
    validateDate(data.date);
    if (!/^\d{2}:\d{2}$/.test(data.startTime || "")) throw new Error("Invalid appointment time.");
    if (!data.customerName || !data.phone || !data.email) {
      throw new Error("Please provide your name, phone and email.");
    }
    const customerName = String(data.customerName).trim().slice(0, 100);
    const phone = String(data.phone).trim().slice(0, 40);
    const email = String(data.email).trim().slice(0, 160).toLowerCase();
    if (!customerName || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Please provide valid contact details.");
    }

    // A token is optional. If supplied, it must be verified by Supabase.
    // The UUID is taken only from Supabase's verified /auth/v1/user response.
    let customer = null;
    if (data.accessToken) {
      customer = verifySupabaseAccessToken(String(data.accessToken));
      if (customer.email && customer.email.toLowerCase() !== email) {
        throw new Error("The booking email must match the signed-in account email.");
      }
    }

    const available = getAvailableSlots(data.date, data.service);
    const slot = available.find(s => s.start === data.startTime);
    if (!slot) throw new Error("This time is no longer available. Please choose another slot.");

    const sheet = getBookingsSheet();
    const booking = [
      String(data.bookingId), data.date, slot.start, slot.end, data.service,
      service.duration, service.price, customerName, phone, email, "Confirmed",
      Utilities.formatDate(new Date(), CONFIG.timezone, "yyyy-MM-dd HH:mm:ss")
    ];
    sheet.appendRow(booking);
    SpreadsheetApp.flush();
    const rowNumber = sheet.getLastRow();

    try {
      if (customer) {
        syncBookingToSupabase({
          bookingId: String(data.bookingId),
          customerId: customer.id,
          serviceName: data.service,
          date: data.date,
          startTime: slot.start,
          endTime: slot.end,
          price: service.price
        });
      }
    } catch (syncError) {
      // Avoid confirming a signed-in booking that cannot appear in its account.
      sheet.deleteRow(rowNumber);
      SpreadsheetApp.flush();
      throw new Error("Your booking could not be linked to your account. No appointment was saved. Please try again or book as a guest.");
    }

    return {
      success: true,
      message: "Your appointment is confirmed.",
      linkedToAccount: Boolean(customer),
      booking: { date: data.date, startTime: slot.start, endTime: slot.end, service: data.service, price: service.price }
    };
  } finally {
    lock.releaseLock();
  }
}

function verifySupabaseAccessToken(accessToken) {
  if (!accessToken || accessToken.length > 5000) throw new Error("Invalid sign-in session.");
  const response = UrlFetchApp.fetch(CONFIG.supabaseUrl + "/auth/v1/user", {
    method: "get",
    headers: {
      "apikey": getSupabasePublishableKey_(),
      "Authorization": "Bearer " + accessToken
    },
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) throw new Error("Your sign-in session is invalid or expired. Please sign in again.");
  const user = JSON.parse(response.getContentText());
  if (!user || !user.id || !user.email || user.email_confirmed_at == null) {
    throw new Error("Please verify your account email before booking while signed in.");
  }
  return { id: user.id, email: user.email };
}

function syncBookingToSupabase(booking) {
  const props = PropertiesService.getScriptProperties();
  const serviceRole = props.getProperty("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRole) throw new Error("Missing server configuration.");
  const start = Utilities.parseDate(booking.date + " " + booking.startTime, CONFIG.timezone, "yyyy-MM-dd HH:mm");
  const end = Utilities.parseDate(booking.date + " " + booking.endTime, CONFIG.timezone, "yyyy-MM-dd HH:mm");
  const payload = {
    booking_ref: booking.bookingId,
    customer_id: booking.customerId,
    service_name: booking.serviceName,
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    price_tnd: booking.price,
    status: "confirmed"
  };
  const response = UrlFetchApp.fetch(CONFIG.supabaseUrl + "/rest/v1/appointments?on_conflict=booking_ref", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    headers: {
      "apikey": serviceRole,
      "Authorization": "Bearer " + serviceRole,
      "Prefer": "resolution=merge-duplicates,return=minimal"
    },
    muteHttpExceptions: true
  });
  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    console.error("Supabase booking sync failed: HTTP " + status);
    throw new Error("Supabase booking sync failed.");
  }
}

function getSupabasePublishableKey_() {
  const key = PropertiesService.getScriptProperties().getProperty("SUPABASE_PUBLISHABLE_KEY");
  if (!key) throw new Error("Missing server configuration.");
  return key;
}

function getBusyIntervals(date) {
  const sheet = getBookingsSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
  return rows.filter(row => row[1] === date && String(row[10]).toLowerCase() !== "cancelled")
    .map(row => ({ start: timeToMinutes(row[2]), end: timeToMinutes(row[3]) + CONFIG.breakMinutes }));
}

function getBookingsSheet() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.sheetName);
  if (!sheet) throw new Error("Bookings sheet not found. Run setup() first.");
  return sheet;
}

function validateDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) throw new Error("Date must use YYYY-MM-DD format.");
  const parsed = Utilities.parseDate(date, CONFIG.timezone, "yyyy-MM-dd");
  if (Utilities.formatDate(parsed, CONFIG.timezone, "yyyy-MM-dd") !== date) throw new Error("Invalid date.");
  const today = Utilities.formatDate(new Date(), CONFIG.timezone, "yyyy-MM-dd");
  if (date < today) throw new Error("Cannot book a date in the past.");
}

function timeToMinutes(time) {
  const parts = time.split(":").map(Number);
  return parts[0] * 60 + parts[1];
}
function minutesToTime(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

function jsonOutput(data, callback) {
  const json = JSON.stringify(data);
  if (callback && /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function getBookingStatus(bookingId) {
  if (!bookingId) throw new Error("Missing booking ID.");
  const sheet = getBookingsSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { saved: false };
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat();
  return { saved: ids.includes(bookingId) };
}
